import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useUser } from '@clerk/clerk-react';
import { LearningTopic } from '../data/learningPath';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { answersInChamorro, askedMeaning } from '../lib/quizWords';
import { asTap, cardQuestion, tapQuiz } from '../lib/tapQuestions';
import { answerArt, meaningArt } from './CardArt';
import { QUIZ_CATEGORIES, judgeAnswer, type QuizQuestion } from '../data/quizData';
import { HISTORICAL_QUIZ_QUESTIONS, isRetiredQuizQuestion, getHistoricalQuestionConceptId } from '../data/historicalQuizQuestions';
import { getQuestionConceptId } from '../data/conceptEvidence';
import { verdictOf } from '../lib/standaloneQuizResume';
import { browserStorage, tabStorage } from '../lib/browserStorage';
import { createClientAttemptId } from '../lib/clientAttemptId';
import { Button } from './Button';
import { LessonDock } from './LessonDock';
import type { Answered } from './study/AnswerList';
import { QuestionPanel } from './study/QuestionPanel';
import { inSeconds, useOpenTime } from '../hooks/useOpenTime';
import { useSaveQuizResult } from '../hooks/useQuizQuery';

interface LessonQuizProps {
  topic: LearningTopic;
  onComplete: (score: number, answers: Answered[]) => void;
  /** Every answer to tap, drawings on them, and only the set of cards with `cardIndex` asked about. */
  picturesFirst?: boolean;
  cardIndex?: number;
  /** How much of the quiz is answered, from 0 to 1. */
  onProgress?: (done: number) => void;
}

const QUESTIONS_PER_QUIZ = 5;
const STORAGE_KEY_PREFIX = 'hafagpt_quiz_';

/** A close answer is neither right nor wrong, so it stays out of the score. */
interface LessonAnswer { userAnswer: string; isCorrect: boolean; isClose?: boolean }

interface SavedQuizState {
  topicId: string;
  attemptId?: string;
  startedAt?: number;
  /** How long the quiz was open so far. A quiz kept by an older page has none. */
  spentMs?: number;
  questionIds: string[];  // Preserve the randomized order
  currentIndex: number;
  correctCount: number;
  answeredQuestions: Record<string, LessonAnswer>;
  timestamp: number;
}

const GUEST = 'anonymous';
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
      || ('spentMs' in state && state.spentMs !== undefined && !(typeof state.spentMs === 'number' && Number.isFinite(state.spentMs) && state.spentMs >= 0))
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

export function LessonQuiz({ topic, onComplete, onProgress, picturesFirst, cardIndex }: LessonQuizProps) {
  const { isSignedIn, user } = useUser();
  const [generation, setGeneration] = useState(0);
  const ownerId = user?.id ?? GUEST;
  return (
    <LessonQuizSession
      key={`${ownerId}:${topic.id}:${generation}`}
      onStartFresh={() => setGeneration(value => value + 1)}
      topic={topic}
      onComplete={onComplete}
      onProgress={onProgress}
      picturesFirst={picturesFirst}
      cardIndex={cardIndex}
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
  onProgress,
  picturesFirst = false,
  cardIndex = 0,
  isSignedIn,
  onStartFresh,
  ownerId,
}: LessonQuizSessionProps) {
  const saveQuizResult = useSaveQuizResult();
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
      || !state.questionIds.every((questionId) => validQuestionIds.has(questionId) || cardQuestion(questionId, topic)
        || (topic.quizCategory === 'verbs' && isRetiredQuizQuestion(questionId) && Object.prototype.hasOwnProperty.call(state.answeredQuestions, questionId)))
    ) {
      clearQuizState(topic.id, ownerId);
      return null;
    }

    return state;
  }, [topic, ownerId]);
  const attemptIdRef = useRef(savedState?.attemptId ?? createClientAttemptId());
  const startedAtRef = useRef(savedState?.startedAt ?? Date.now());
  const askedToResume = savedState !== null && savedState.currentIndex > 0;
  const openTime = useOpenTime(savedState ? savedState.spentMs ?? null : 0, !askedToResume, spentMs => {
    // Only this attempt, and only while it's kept. A finished quiz or one started fresh stays as it is.
    const kept = loadQuizState(topic.id, ownerId);
    if (kept?.attemptId === attemptIdRef.current && kept.spentMs !== undefined && kept.spentMs < spentMs) saveQuizState({ ...kept, spentMs }, ownerId);
  });
  const completionStartedRef = useRef(false);
  
  // Get questions for this topic - preserve order if we have saved state
  const allQuestions = useMemo(() => {
    const category = QUIZ_CATEGORIES.find(c => c.id === topic.quizCategory);
    if (!category) return [];
    
    // If we have saved state with question IDs, use that order
    if (savedState?.questionIds) {
      const questionMap = new Map([...HISTORICAL_QUIZ_QUESTIONS, ...category.questions].map(q => [q.id, q]));
      const restoredQuestions = savedState.questionIds
        .map(id => cardQuestion(id, topic) ?? questionMap.get(id))
        .filter((q): q is QuizQuestion => q !== undefined)
        .map(question => {
          const given = savedState.answeredQuestions[question.id]?.userAnswer;
          const tap = picturesFirst ? asTap(question, topic) : question;
          // An answer that was typed before the setting changed stays as it was typed.
          return given === undefined || tap.options?.includes(given) ? tap : question;
        });
      
      if (restoredQuestions.length === savedState.questionIds.length) {
        return restoredQuestions;
      }
    }
    
    if (picturesFirst) return tapQuiz(topic, cardIndex);
    // Otherwise, shuffle and take first N questions
    const shuffled = [...category.questions].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, QUESTIONS_PER_QUIZ);
    // The quiz stays as it was dealt when the setting changes in another tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const [answeredQuestions, setAnsweredQuestions] = useState<Record<string, LessonAnswer>>(
    savedState?.answeredQuestions ?? {}
  );
  const [showResumePrompt, setShowResumePrompt] = useState(askedToResume);
  const [isSavingResult, setIsSavingResult] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Save state whenever it changes
  const persistState = useCallback(() => {
    if (allQuestions.length === 0) return;
    
    const state: SavedQuizState = {
      topicId: topic.id,
      attemptId: attemptIdRef.current,
      startedAt: startedAtRef.current,
      spentMs: openTime.count() ?? undefined,
      questionIds: allQuestions.map(q => q.id),
      currentIndex,
      correctCount,
      answeredQuestions,
      timestamp: Date.now(),
    };
    saveQuizState(state, ownerId);
  }, [topic.id, ownerId, allQuestions, currentIndex, correctCount, answeredQuestions, openTime]);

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
  // Chamorro answers have their sound: a picture there would give their meaning away, so the word that is asked for has it instead.
  const deck = DEFAULT_FLASHCARD_DECKS[topic.flashcardCategory]?.cards ?? [];
  const colors = topic.flashcardCategory === 'colors';
  const pictures = picturesFirst && currentQuestion?.options && !answersInChamorro(currentQuestion.question)
    ? answerArt(currentQuestion.options, deck, colors, '!h-14 !w-14 flex-none') : null;
  const asked = picturesFirst && currentQuestion ? askedMeaning(currentQuestion.question) : undefined;
  const askedArt = asked && meaningArt(asked, deck, colors, 'mb-3 !h-20 !w-20 short:!hidden');
  const done = allQuestions.length ? (currentIndex + (isAnswered ? 1 : 0)) / allQuestions.length : 0;
  useEffect(() => { onProgress?.(done); }, [onProgress, done]);
  const isLastQuestion = currentIndex === allQuestions.length - 1;

  const isChoice = currentQuestion?.type === 'multiple_choice';
  const recordedAnswer = isAnswered && currentQuestion ? answeredQuestions[currentQuestion.id] : undefined;
  const verdict = recordedAnswer ? verdictOf(recordedAnswer) : null;

  const handleStartFresh = () => {
    clearQuizState(topic.id, ownerId);
    onStartFresh();
  };

  if (allQuestions.length === 0) {
    return (
      <>
        <p className="py-8 text-lg">No quiz questions available for this topic.</p>
        <LessonDock><Button size="large" onClick={() => onComplete(100, [])} className="w-full">Continue anyway</Button></LessonDock>
      </>
    );
  }

  // Show resume prompt if there's saved progress
  if (showResumePrompt && savedState) {
    return (
      <>
        <h3 className="pt-4 text-3xl font-extrabold tracking-tight">Continue quiz?</h3>
        <p className="mt-2 text-lg">
          You were on question {savedState.currentIndex + 1} of {allQuestions.length} with {savedState.correctCount} correct answer{savedState.correctCount !== 1 ? 's' : ''}.
        </p>
        <LessonDock>
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button size="large" onClick={() => { openTime.run(true); setShowResumePrompt(false); }} className="min-h-[3.25rem] w-full text-[1.0625rem]">Continue where I left off</Button>
            <Button size="large" variant="secondary" onClick={handleStartFresh} className="w-full">Start fresh</Button>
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
    if (skip) setTypedAnswer('');

    if (result === 'correct') {
      setCorrectCount(prev => prev + 1);
    }
    setAnsweredQuestions(prev => ({
      ...prev,
      [currentQuestion.id]: { userAnswer, isCorrect: result === 'correct', ...(result === 'close' ? { isClose: true } : {}) },
    }));
    setIsAnswered(true);
  };

  const handleNext = async () => {
    if (isLastQuestion) {
      if (completionStartedRef.current) return;
      completionStartedRef.current = true;
      // The quiz is over: waiting to send a failed result again isn't part of it.
      openTime.run(false);
      setSaveError(null);
      
      // Calculate final score
      const scoredQuestions = allQuestions.filter((question) => !answeredQuestions[question.id]?.isClose);
      const score = scoredQuestions.length ? Math.round((correctCount / scoredQuestions.length) * 100) : 0;
      if (isSignedIn) {
        const answers = allQuestions.flatMap((question) => {
          const answer = answeredQuestions[question.id];
          if (!answer) return [];
          return [{
            question_id: question.id,
            question_text: question.question,
            question_type: question.type,
            user_answer: answer.userAnswer,
            correct_answer: question.correctAnswer,
            is_correct: answer.isCorrect,
            ...(answer.isClose ? { is_close: true as const } : {}),
            explanation: question.explanation,
            concept_id: (getQuestionConceptId(question.id) ?? getHistoricalQuestionConceptId(question.id)),
          }];
        });

        if (scoredQuestions.length > 0 && answers.length === allQuestions.length) {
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
              time_spent_seconds: inSeconds(openTime.count()),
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
      onComplete(score, allQuestions.flatMap(question => {
        const answer = answeredQuestions[question.id];
        return answer ? [{ question: question.question, said: answer.userAnswer, answer: question.correctAnswer, verdict: verdictOf(answer) }] : [];
      }));
    } else {
      setCurrentIndex(currentIndex + 1);
      setSelectedAnswer(null);
      setTypedAnswer('');
      setIsAnswered(false);
    }
  };

  return (
    <>
      <div className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-x-4 text-base text-muted">
        <span>Question {currentIndex + 1} of {allQuestions.length}</span>
        <span>{correctCount} correct</span>
      </div>
      <QuestionPanel
        id="lesson-quiz" question={currentQuestion} pictures={pictures} above={askedArt} focusFirst={askedToResume}
        answer={isChoice ? selectedAnswer ?? '' : typedAnswer} verdict={verdict}
        onAnswer={isChoice ? setSelectedAnswer : setTypedAnswer} onCheck={checkAnswer}
        next={{
          label: isSavingResult ? 'Saving result…' : saveError ? 'Retry saving result' : isLastQuestion ? 'See results' : 'Next question',
          go: () => void handleNext(), busy: isSavingResult, error: saveError,
        }}
      />
    </>
  );
}
