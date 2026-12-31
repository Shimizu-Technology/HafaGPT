import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { ArrowRight, Check, Lightbulb, X } from 'lucide-react';
import { useUser } from '@clerk/clerk-react';
import { LearningTopic } from '../data/learningPath';
import { QUIZ_CATEGORIES, judgeAnswer, type AnswerVerdict, type QuizQuestion } from '../data/quizData';
import { HISTORICAL_QUIZ_QUESTIONS, isRetiredQuizQuestion, getHistoricalQuestionConceptId } from '../data/historicalQuizQuestions';
import { getQuestionConceptId } from '../data/conceptEvidence';
import { verdictOf } from '../lib/standaloneQuizResume';
import { browserStorage, tabStorage } from '../lib/browserStorage';
import { createClientAttemptId } from '../lib/clientAttemptId';
import { usePlaceholder } from '../hooks/usePlaceholder';
import { Button } from './Button';
import { LessonDock } from './LessonDock';
import { LearnerProgress } from './LearnerProgress';
import { PronunciationButton } from './PronunciationButton';
import { TTSDisclaimer } from './TTSDisclaimer';
import { useSaveQuizResult } from '../hooks/useQuizQuery';

interface LessonQuizProps {
  topic: LearningTopic;
  onComplete: (score: number) => void;
}

const QUESTIONS_PER_QUIZ = 5;
const STORAGE_KEY_PREFIX = 'hafagpt_quiz_';

/** A close answer is neither right nor wrong, so it stays out of the score. */
interface LessonAnswer { userAnswer: string; isCorrect: boolean; isClose?: boolean }

const TYPED_ANSWER_CLASS: Record<AnswerVerdict, string> = {
  correct: '!border-emerald-500 border-emerald-500 !bg-emerald-50 dark:!bg-emerald-950',
  close: '!border-amber-500 border-amber-500 !bg-amber-50 dark:!bg-amber-950',
  incorrect: '!border-red-500 border-red-500 !bg-red-50 dark:!bg-red-950',
};

interface SavedQuizState {
  topicId: string;
  attemptId?: string;
  startedAt?: number;
  questionIds: string[];  // Preserve the randomized order
  currentIndex: number;
  correctCount: number;
  answeredQuestions: Record<string, LessonAnswer>;
  timestamp: number;
}

const GUEST = 'anonymous';
/** Next takes Check's place, so the second half of a double tap would skip the answer. A key press has no `detail` and is never held back. */
const isSecondTap = (detail: number, checkedAt: number) => detail > 0 && performance.now() - checkedAt < 500;
const storeFor = (ownerId: string) => ownerId === GUEST ? tabStorage : browserStorage;

function getStorageKey(topicId: string, ownerId: string) {
  return `${STORAGE_KEY_PREFIX}${ownerId}_${topicId}`;
}

function saveQuizState(state: SavedQuizState, ownerId: string) {
  try {
    storeFor(ownerId).set(getStorageKey(state.topicId, ownerId), JSON.stringify(state));
  } catch (e) {
    console.warn('Failed to save quiz state:', e);
  }
}

function loadQuizState(topicId: string, ownerId: string): SavedQuizState | null {
  try {
    const saved = storeFor(ownerId).get(getStorageKey(topicId, ownerId));
    if (!saved) return null;
    
    const state: unknown = JSON.parse(saved);
    if (
      typeof state !== 'object'
      || state === null
      || !('topicId' in state)
      || state.topicId !== topicId
      || !('questionIds' in state)
      || !Array.isArray(state.questionIds)
      || state.questionIds.length === 0
      || state.questionIds.length > QUESTIONS_PER_QUIZ
      || !state.questionIds.every((questionId) => typeof questionId === 'string')
      || new Set(state.questionIds).size !== state.questionIds.length
      || !('currentIndex' in state)
      || typeof state.currentIndex !== 'number'
      || !Number.isInteger(state.currentIndex)
      || state.currentIndex < 0
      || state.currentIndex >= state.questionIds.length
      || !('correctCount' in state)
      || typeof state.correctCount !== 'number'
      || !Number.isInteger(state.correctCount)
      || state.correctCount < 0
      || state.correctCount > state.questionIds.length
      || !('answeredQuestions' in state)
      || typeof state.answeredQuestions !== 'object'
      || state.answeredQuestions === null
      || Array.isArray(state.answeredQuestions)
      || !Object.values(state.answeredQuestions).every((answer) => (
        typeof answer === 'object'
        && answer !== null
        && 'userAnswer' in answer
        && typeof answer.userAnswer === 'string'
        && 'isCorrect' in answer
        && typeof answer.isCorrect === 'boolean'
        && (!('isClose' in answer) || (typeof answer.isClose === 'boolean' && !(answer.isClose && answer.isCorrect)))
      ))
      || !((state.questionIds as string[]).slice(0, state.currentIndex)).every(
        (questionId) => questionId in (state.answeredQuestions as Record<string, unknown>),
      )
      || !Object.keys(state.answeredQuestions).every((questionId) =>
        (state.questionIds as string[])
          .slice(0, (state.currentIndex as number) + 1)
          .includes(questionId),
      )
      || ![
        state.currentIndex,
        state.currentIndex + 1,
      ].includes(Object.keys(state.answeredQuestions).length)
      || state.correctCount !== Object.values(state.answeredQuestions)
        .filter((answer) => (
          typeof answer === 'object'
          && answer !== null
          && 'isCorrect' in answer
          && answer.isCorrect === true
        )).length
      || !('timestamp' in state)
      || typeof state.timestamp !== 'number'
      || !Number.isFinite(state.timestamp)
      || ('attemptId' in state && state.attemptId !== undefined && typeof state.attemptId !== 'string')
      || ('startedAt' in state && state.startedAt !== undefined && (
        typeof state.startedAt !== 'number' || !Number.isFinite(state.startedAt)
      ))
    ) {
      clearQuizState(topicId, ownerId);
      return null;
    }
    
    // Keep meaningful work available across learning days.
    const RESUME_WINDOW = 30 * 24 * 60 * 60 * 1000;
    if (Date.now() - state.timestamp > RESUME_WINDOW) {
      clearQuizState(topicId, ownerId);
      return null;
    }
    
    return state as SavedQuizState;
  } catch (e) {
    console.warn('Failed to load quiz state:', e);
    clearQuizState(topicId, ownerId);
    return null;
  }
}

function clearQuizState(topicId: string, ownerId: string) {
  try {
    storeFor(ownerId).remove(getStorageKey(topicId, ownerId));
  } catch (e) {
    console.warn('Failed to clear quiz state:', e);
  }
}

export function LessonQuiz({ topic, onComplete }: LessonQuizProps) {
  const { isSignedIn, user } = useUser();
  const [generation, setGeneration] = useState(0);
  const ownerId = user?.id ?? GUEST;
  return (
    <LessonQuizSession
      key={`${ownerId}:${topic.id}:${generation}`}
      onStartFresh={() => setGeneration(value => value + 1)}
      topic={topic}
      onComplete={onComplete}
      isSignedIn={Boolean(isSignedIn)}
      ownerId={ownerId}
    />
  );
}

interface LessonQuizSessionProps extends LessonQuizProps {
  onStartFresh: () => void;
  isSignedIn: boolean;
  ownerId: string;
}

function LessonQuizSession({
  topic,
  onComplete,
  isSignedIn,
  onStartFresh,
  ownerId,
}: LessonQuizSessionProps) {
  const saveQuizResult = useSaveQuizResult();
  const questionRef = useRef<HTMLHeadingElement>(null);
  const answerField = usePlaceholder('Type your answer...', 'Type here');
  const nextRef = useRef<HTMLButtonElement>(null);
  const justChecked = useRef(false);
  const checkedAt = useRef(-Infinity);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  // Try to restore saved state first
  const savedState = useMemo(() => {
    const state = loadQuizState(topic.id, ownerId);
    if (!state) return null;

    const category = QUIZ_CATEGORIES.find((candidate) => candidate.id === topic.quizCategory);
    const validQuestionIds = new Set(category?.questions.map((question) => question.id) ?? []);
    // Retain answered history; remove only unanswered retired questions.
    if (topic.quizCategory === 'verbs') {
      const keep = (id: string) => !isRetiredQuizQuestion(id)
        || Object.prototype.hasOwnProperty.call(state.answeredQuestions, id);
      const retainedBeforeCurrent = state.questionIds.slice(0, state.currentIndex).filter(keep).length;
      state.questionIds = state.questionIds.filter(keep);
      if (!state.questionIds.length) return null;
      state.currentIndex = Math.min(retainedBeforeCurrent, state.questionIds.length - 1);
    }
    const expectedQuestionCount = Math.min(QUESTIONS_PER_QUIZ, validQuestionIds.size);
    if (
      (topic.quizCategory !== 'verbs' && state.questionIds.length !== expectedQuestionCount)
      || !state.questionIds.every((questionId) => validQuestionIds.has(questionId)
        || (topic.quizCategory === 'verbs' && isRetiredQuizQuestion(questionId) && Object.prototype.hasOwnProperty.call(state.answeredQuestions, questionId)))
    ) {
      clearQuizState(topic.id, ownerId);
      return null;
    }

    return state;
  }, [topic.id, topic.quizCategory, ownerId]);
  const attemptIdRef = useRef(savedState?.attemptId ?? createClientAttemptId());
  const startedAtRef = useRef(savedState?.startedAt ?? Date.now());
  const completionStartedRef = useRef(false);
  
  // Get questions for this topic - preserve order if we have saved state
  const allQuestions = useMemo(() => {
    const category = QUIZ_CATEGORIES.find(c => c.id === topic.quizCategory);
    if (!category) return [];
    
    // If we have saved state with question IDs, use that order
    if (savedState?.questionIds) {
      const questionMap = new Map([...HISTORICAL_QUIZ_QUESTIONS, ...category.questions].map(q => [q.id, q]));
      const restoredQuestions = savedState.questionIds
        .map(id => questionMap.get(id))
        .filter((q): q is QuizQuestion => q !== undefined);
      
      if (restoredQuestions.length === savedState.questionIds.length) {
        return restoredQuestions;
      }
    }
    
    // Otherwise, shuffle and take first N questions
    const shuffled = [...category.questions].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, QUESTIONS_PER_QUIZ);
  }, [topic.quizCategory, savedState]);

  const restoredCurrentQuestion = savedState
    ? allQuestions[savedState.currentIndex]
    : undefined;
  const restoredCurrentAnswer = restoredCurrentQuestion
    ? savedState?.answeredQuestions[restoredCurrentQuestion.id]
    : undefined;

  // Initialize state from saved or fresh
  const [currentIndex, setCurrentIndex] = useState(savedState?.currentIndex ?? 0);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(
    restoredCurrentQuestion?.type === 'multiple_choice'
      ? restoredCurrentAnswer?.userAnswer ?? null
      : null,
  );
  const [typedAnswer, setTypedAnswer] = useState(
    restoredCurrentQuestion?.type !== 'multiple_choice'
      ? restoredCurrentAnswer?.userAnswer ?? ''
      : '',
  );
  const [isAnswered, setIsAnswered] = useState(Boolean(restoredCurrentAnswer));
  const [correctCount, setCorrectCount] = useState(savedState?.correctCount ?? 0);
  const [showHint, setShowHint] = useState(false);
  const [answeredQuestions, setAnsweredQuestions] = useState<Record<string, LessonAnswer>>(
    savedState?.answeredQuestions ?? {}
  );
  const [showResumePrompt, setShowResumePrompt] = useState(
    savedState !== null && savedState.currentIndex > 0
  );
  const [isSavingResult, setIsSavingResult] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const previousQuestion = useRef({ index: currentIndex, prompt: showResumePrompt });
  useEffect(() => {
    const changed = previousQuestion.current.index !== currentIndex || previousQuestion.current.prompt !== showResumePrompt;
    previousQuestion.current = { index: currentIndex, prompt: showResumePrompt };
    if (changed && !showResumePrompt) questionRef.current?.focus();
  }, [currentIndex, showResumePrompt]);

  // The field and "I don't know" both go once a question is answered. Focus goes to the next step instead of being lost.
  useEffect(() => {
    if (isAnswered && justChecked.current) nextRef.current?.focus();
    justChecked.current = false;
  }, [isAnswered]);

  // Save state whenever it changes
  const persistState = useCallback(() => {
    if (allQuestions.length === 0) return;
    
    const state: SavedQuizState = {
      topicId: topic.id,
      attemptId: attemptIdRef.current,
      startedAt: startedAtRef.current,
      questionIds: allQuestions.map(q => q.id),
      currentIndex,
      correctCount,
      answeredQuestions,
      timestamp: Date.now(),
    };
    saveQuizState(state, ownerId);
  }, [topic.id, ownerId, allQuestions, currentIndex, correctCount, answeredQuestions]);

  // Persist on state changes
  useEffect(() => {
    if (allQuestions.length > 0 && currentIndex < allQuestions.length) {
      persistState();
    }
  }, [currentIndex, correctCount, answeredQuestions, persistState, allQuestions.length]);

  // Warn user before leaving the page
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      // Only warn while an account's quiz is in progress. Without one, the place is kept here and nothing is lost.
      if (isSignedIn && (currentIndex > 0 || isAnswered)) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [currentIndex, isAnswered, isSignedIn]);

  const currentQuestion = allQuestions[currentIndex];
  const progress = ((currentIndex + 1) / allQuestions.length) * 100;
  const isLastQuestion = currentIndex === allQuestions.length - 1;

  const recordedAnswer = isAnswered && currentQuestion ? answeredQuestions[currentQuestion.id] : undefined;
  const verdict = recordedAnswer ? verdictOf(recordedAnswer) : null;
  const isCorrect = verdict === 'correct';

  const handleStartFresh = () => {
    clearQuizState(topic.id, ownerId);
    onStartFresh();
  };

  if (allQuestions.length === 0) {
    return (
      <>
        <p className="py-8 text-lg">No quiz questions available for this topic.</p>
        <LessonDock><Button size="large" onClick={() => onComplete(100)} className="w-full">Continue anyway</Button></LessonDock>
      </>
    );
  }

  // Show resume prompt if there's saved progress
  if (showResumePrompt && savedState) {
    return (
      <>
        <h3 id="lesson-quiz-question" ref={questionRef} tabIndex={-1} className="pt-4 text-3xl font-extrabold tracking-tight focus:outline-none">Continue Quiz?</h3>
        <p className="mt-2 text-lg">
          You were on question {savedState.currentIndex + 1} of {allQuestions.length} with {savedState.correctCount} correct answer{savedState.correctCount !== 1 ? 's' : ''}.
        </p>
        <LessonDock>
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button size="large" onClick={() => setShowResumePrompt(false)} className="min-h-[3.25rem] w-full text-[1.0625rem]">Continue Where I Left Off</Button>
            <Button size="large" variant="secondary" onClick={handleStartFresh} className="w-full">Start Fresh</Button>
          </div>
        </LessonDock>
      </>
    );
  }

  const checkAnswer = (skip = false) => {
    if (!currentQuestion) return;

    const userAnswer = currentQuestion.type === 'multiple_choice'
      ? selectedAnswer ?? ''
      : skip ? '' : typedAnswer.trim();
    const result = judgeAnswer(currentQuestion, userAnswer);

    if (result === 'correct') {
      setCorrectCount(prev => prev + 1);
    }
    setAnsweredQuestions(prev => ({
      ...prev,
      [currentQuestion.id]: { userAnswer, isCorrect: result === 'correct', ...(result === 'close' ? { isClose: true } : {}) },
    }));
    justChecked.current = true;
    checkedAt.current = performance.now();
    setIsAnswered(true);
  };

  const handleNext = async () => {
    if (isLastQuestion) {
      if (completionStartedRef.current) return;
      completionStartedRef.current = true;
      setSaveError(null);
      
      // Calculate final score
      const scoredQuestions = allQuestions.filter((question) => !answeredQuestions[question.id]?.isClose);
      const score = scoredQuestions.length ? Math.round((correctCount / scoredQuestions.length) * 100) : 0;
      if (isSignedIn) {
        const answers = scoredQuestions.flatMap((question) => {
          const answer = answeredQuestions[question.id];
          if (!answer) return [];
          return [{
            question_id: question.id,
            question_text: question.question,
            question_type: question.type,
            user_answer: answer.userAnswer,
            correct_answer: question.correctAnswer,
            is_correct: answer.isCorrect,
            explanation: question.explanation,
            concept_id: (getQuestionConceptId(question.id) ?? getHistoricalQuestionConceptId(question.id)),
          }];
        });

        if (answers.length > 0 && answers.length === scoredQuestions.length) {
          const categoryTitle = QUIZ_CATEGORIES.find(
            (category) => category.id === topic.quizCategory,
          )?.title ?? topic.title;
          setIsSavingResult(true);
          try {
            await saveQuizResult.mutateAsync({
              category_id: topic.quizCategory,
              category_title: categoryTitle,
              score: correctCount,
              total: scoredQuestions.length,
              time_spent_seconds: Math.max(
                0,
                Math.round((Date.now() - startedAtRef.current) / 1000),
              ),
              answers,
              client_attempt_id: attemptIdRef.current,
              learning_context: {
                topic_id: topic.id,
                source: 'lesson',
                assessment_id: `v1:lesson:${topic.id}:embedded-quiz`,
              },
            });
          } catch {
            if (!active.current) return;
            completionStartedRef.current = false;
            setIsSavingResult(false);
            setSaveError('We could not save your result. Keep this page open and try again.');
            return;
          }
        }
      }
      if (!active.current) return;
      clearQuizState(topic.id, ownerId);
      setIsSavingResult(false);
      onComplete(score);
    } else {
      setCurrentIndex(currentIndex + 1);
      setSelectedAnswer(null);
      setTypedAnswer('');
      setIsAnswered(false);
      setShowHint(false);
    }
  };

  const isChoice = currentQuestion.type === 'multiple_choice';
  return (
    <>
      <div className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-x-4 text-base text-muted">
        <span>Question {currentIndex + 1} of {allQuestions.length}</span>
        <span>{correctCount} correct</span>
      </div>
      <LearnerProgress value={progress} label="Quiz progress" />
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">{!verdict ? '' : isCorrect ? 'Correct.' : verdict === 'close' ? `Close, so this one isn't scored. The answer here is ${currentQuestion.correctAnswer}` : `Incorrect. Correct answer: ${currentQuestion.correctAnswer}`}</p>

      <div className="mt-5 flex items-start justify-between gap-2 bigtext:flex-wrap">
        <h3 id="lesson-quiz-question" ref={questionRef} tabIndex={-1} className="min-w-0 text-balance break-words text-2xl bigtext:basis-full font-bold leading-snug tracking-tight focus:outline-none sm:text-3xl">{currentQuestion.question}</h3>
        <PronunciationButton key={currentQuestion.id} text={currentQuestion.question} label="Hear it" />
      </div>
      <p id="lesson-quiz-instructions" className="mb-4 mt-1 text-base text-muted">{isChoice ? 'Choose one answer, then check it.' : 'Type your answer. Marks like å are nice to have, not needed.'}</p>

      {isChoice ? (
        <div role="group" aria-labelledby="lesson-quiz-question" aria-describedby="lesson-quiz-instructions" className="space-y-3">
          {currentQuestion.options?.map((option, idx) => {
            const isSelected = selectedAnswer === option;
            const isRight = isAnswered && option === currentQuestion.correctAnswer;
            const isWrong = isAnswered && isSelected && !isRight;
            const look = isRight ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950'
              : isWrong ? 'border-red-600 bg-red-50 dark:border-red-400 dark:bg-red-950'
              : isSelected ? 'border-coral-600 bg-coral-100'
              : 'border-brown-300 bg-surface dark:border-brown-500';
            return (
              // One row: the answer, and its sound beside it, inside the same frame.
              <div key={idx} className={`flex items-stretch rounded-2xl border-2 transition-colors bigtext:flex-col ${look}`}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => !isAnswered && setSelectedAnswer(option)}
                  disabled={isAnswered}
                  className="selectable flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-l-2xl px-4 py-2 text-left text-lg font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-role disabled:cursor-default"
                >
                  <span className="min-w-0 break-words">{option}</span>
                  <span className="flex h-6 w-6 flex-none items-center justify-center" aria-hidden="true">
                    {isRight && <Check className="h-6 w-6 text-emerald-700 dark:text-emerald-300" strokeWidth={3} />}
                    {isWrong && <X className="h-6 w-6 text-red-700 dark:text-red-300" strokeWidth={3} />}
                  </span>
                </button>
                <div className="flex flex-none items-center pr-1"><PronunciationButton key={`${currentQuestion.id}:${idx}`} text={option} label="Hear it" /></div>
              </div>
            );
          })}
        </div>
      ) : (
        <div>
          <input
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-labelledby="lesson-quiz-question"
            aria-describedby="lesson-quiz-instructions"
            value={typedAnswer}
            onChange={(e) => setTypedAnswer(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              // Without this the same press would also land on Next Question, which takes the focus.
              e.preventDefault();
              if (!isAnswered && typedAnswer.trim()) checkAnswer();
            }}
            disabled={isAnswered}
            {...answerField}
            className={`field min-h-14 border-2 text-lg font-semibold ${verdict ? TYPED_ANSWER_CLASS[verdict] : ''}`}
          />
          {/* The same height before and after the answer, so nothing below it moves. */}
          <div className="flex min-h-14 items-center">
            {!isAnswered && (
              <button type="button" onClick={() => { setTypedAnswer(''); checkAnswer(true); }} className="min-h-11 text-left text-base font-semibold text-coral-700 underline underline-offset-4">
                I don't know — show me the answer
              </button>
            )}
            {verdict === 'close' && <p className="text-base">Close, so this one isn't scored. The answer here is <strong>{currentQuestion.correctAnswer}</strong>.</p>}
            {verdict === 'incorrect' && <p className="text-base">Correct answer: <strong>{currentQuestion.correctAnswer}</strong></p>}
          </div>
        </div>
      )}

      <div className="mt-4 min-h-24">
        {currentQuestion.hint && !isAnswered && (
          <>
            <button type="button" onClick={() => setShowHint(!showHint)} aria-label={showHint ? 'Hide hint' : 'Show hint'} aria-expanded={showHint} aria-controls="lesson-quiz-hint" className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-coral-700">
              <Lightbulb className="h-5 w-5" aria-hidden="true" /> {showHint ? 'Hide hint' : 'Hint'}
            </button>
            {showHint && (
              <div id="lesson-quiz-hint" className="flex items-center justify-between gap-2 bigtext:flex-wrap text-base">
                <p>{currentQuestion.hint}</p>
                <PronunciationButton text={currentQuestion.hint} label="Hear it" />
              </div>
            )}
          </>
        )}
        {isAnswered && currentQuestion.explanation && (
          <div className="flex items-center justify-between gap-2 bigtext:flex-wrap rounded-2xl bg-surface-subtle py-3 pl-4 pr-1 text-base">
            <p>{currentQuestion.explanation}</p>
            <PronunciationButton text={currentQuestion.explanation} label="Hear it" />
          </div>
        )}
      </div>
      <TTSDisclaimer variant="inline" className="mt-4" />

      <LessonDock>
        {saveError && <p role="alert" className="mb-3 text-base font-semibold text-danger">{saveError}</p>}
        {!isAnswered ? (
          <Button size="large" onClick={() => checkAnswer()} disabled={isChoice ? !selectedAnswer : !typedAnswer.trim()} className="min-h-[3.25rem] w-full text-[1.0625rem]">Check Answer</Button>
        ) : (
          <Button ref={nextRef} size="large" onClick={event => { if (!isSecondTap(event.detail, checkedAt.current)) void handleNext(); }} disabled={isSavingResult} className="min-h-[3.25rem] w-full text-[1.0625rem]">
            {isSavingResult ? 'Saving Result…' : saveError ? 'Retry Saving Result' : isLastQuestion ? 'See Results' : 'Next Question'}
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Button>
        )}
      </LessonDock>
    </>
  );
}
