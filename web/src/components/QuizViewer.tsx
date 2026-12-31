import { PageLoading } from './PageState';
import { getHistoricalQuestionConceptId } from '../data/historicalQuizQuestions';
import { useState, useEffect, useRef } from 'react';
import { useParams, Link, useLocation, useSearchParams, useNavigate } from 'react-router-dom';
import { Check, Minus, X, ChevronRight, RotateCcw, Trophy, Brain, Lightbulb, HelpCircle, BookOpen } from 'lucide-react';
import { getQuizCategory, shuffleQuestions, judgeAnswer, type AnswerVerdict, type QuizQuestion } from '../data/quizData';
import { saveQuizAttempt } from '../lib/quizLocalStats';
import { useSaveQuizResult, type SaveQuizResultParams } from '../hooks/useQuizQuery';
import { useDictionaryQuiz, DictionaryQuizQuestion } from '../hooks/useVocabularyQuery';
import { useUser } from '@clerk/clerk-react';
import { useSubscription } from '../hooks/useSubscription';
import { UpgradePrompt } from './UpgradePrompt';
import { PronunciationButton } from './PronunciationButton';
import { LearnerProgress } from './LearnerProgress';
import { TTSDisclaimer } from './TTSDisclaimer';
import { LearnerPageHeader, LearnerPageShell } from './LearnerPage';
import { ContentTrustNote } from './ContentTrustNote';
import { DICTIONARY_CONTENT_TRUST, getLessonTrust } from '../data/contentTrust';
import { ALL_TOPICS } from '../data/learningPath';
import { getQuestionConceptId } from '../data/conceptEvidence';
import { readTopicReturn } from '../lib/topicReturn';
import { createClientAttemptId } from '../lib/clientAttemptId';
import { getLearningReturn, readLearningContext } from '../lib/lessonPractice';
import { usePendingNavigationBlocker } from '../hooks/usePendingNavigationBlocker';
import { useTodaySessionProgress } from '../hooks/useTodaySession';
import { loadStandaloneQuiz, saveStandaloneQuiz, clearStandaloneQuiz, forgetQuizStart, newQuizStart, unopenedQuizStart, verdictOf, type QuizResumeResult } from '../lib/standaloneQuizResume';
import { appRoutes, currentAppPath } from '../lib/routes';

type AnswerState = 'unanswered' | AnswerVerdict;

const ANSWER_FIELD_CLASS: Record<AnswerState, string> = {
  unanswered: 'border-cream-200 dark:border-brown-700 focus:border-coral-400 bg-white dark:bg-brown-900',
  correct: 'border-green-500 bg-green-50 dark:bg-green-900/20',
  close: 'border-amber-500 bg-amber-50 dark:bg-amber-900/20',
  incorrect: 'border-red-500 bg-red-50 dark:bg-red-900/20',
};
const REVIEW_CLASS: Record<AnswerVerdict, string> = {
  correct: 'bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800',
  close: 'bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800',
  incorrect: 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800',
};

function VerdictIcon({ verdict, className }: { verdict: AnswerVerdict; className: string }) {
  if (verdict === 'correct') return <Check className={`${className} text-green-600 dark:text-green-400`} aria-hidden="true" />;
  if (verdict === 'close') return <Minus className={`${className} text-amber-700 dark:text-amber-400`} aria-hidden="true" />;
  return <X className={`${className} text-red-600 dark:text-red-400`} aria-hidden="true" />;
}

/** Adapt an API-generated dictionary question to the shared quiz model. */
function convertDictionaryQuestion(dq: DictionaryQuizQuestion): QuizQuestion {
  if (dq.type === 'multiple_choice') {
    return {
      id: dq.id,
      wordId: dq.word_id,
      type: 'multiple_choice',
      question: dq.question,
      options: dq.options || [],
      correctAnswer: dq.options?.[dq.correct_answer as number] || '',
      explanation: dq.explanation,
      trust: dq.trust,
    };
  } else {
    return {
      id: dq.id,
      wordId: dq.word_id,
      type: 'type_answer',
      question: dq.question,
      correctAnswer: dq.correct_answer as string,
      acceptableAnswers: dq.acceptable_answers,
      closeAnswers: dq.close_answers ?? [],
      hint: dq.hint,
      explanation: dq.explanation,
      trust: dq.trust,
    };
  }
}

/** Run curated or dictionary quizzes with matching source-trust context. */
export function QuizViewer() {
  const { categoryId } = useParams<{ categoryId: string }>();
  const { user } = useUser();
  const [searchParams] = useSearchParams();
  const [joined, setJoined] = useState(0); // Goes up to reopen the page on a quiz that another tab saved
  return <QuizViewerSession key={`${user?.id ?? 'guest'}:${categoryId}:${searchParams.get('count') || ''}:${joined}`} onJoinSaved={() => setJoined(count => count + 1)} />;
}
function QuizViewerSession({ onJoinSaved }: { onJoinSaved: () => void }) {
  const { categoryId } = useParams<{ categoryId: string }>();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const { isSignedIn, user } = useUser();
  const ownerId = user?.id ?? 'guest';
  const { completeStep } = useTodaySessionProgress();
  const saveQuizResultMutation = useSaveQuizResult();
  const startTimeRef = useRef<number>(Date.now());
  const clientAttemptIdRef = useRef(createClientAttemptId());
  const { canUse, reserveUse, subscription, getCount, getLimit, isLoading: subscriptionLoading } = useSubscription();
  const questionRef = useRef<HTMLHeadingElement>(null);
  const [showUpgradePrompt, setShowUpgradePrompt] = useState(false);
  const [usageChecked, setUsageChecked] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const usageCheckRef = useRef(false); // The page asks once by itself; after a failure only the learner asks again
  const requestPendingRef = useRef(false); // One start or restart request at a time
  const startRef = useRef<{ id: string; stored: boolean } | null>(null); // The start this page sent, until its quiz opens
  const restartApprovedRef = useRef(false); // An approved restart that still needs its questions
  
  // Check if this is a dictionary quiz (category starts with "dict-")
  const isDictionaryQuiz = categoryId?.startsWith('dict-');
  const actualCategoryId = isDictionaryQuiz ? categoryId?.replace('dict-', '') : categoryId;
  const parsedCount = Number(searchParams.get('count') || '10');
  const questionCount = Number.isInteger(parsedCount) ? Math.max(1, Math.min(50, parsedCount)) : 10;
  const loadSaved = () => loadStandaloneQuiz(ownerId, categoryId ?? '', questionCount,
    !isDictionaryQuiz && categoryId ? new Set(getQuizCategory(categoryId)?.questions.map(question => question.id) ?? []) : undefined);
  const [savedQuiz] = useState(loadSaved);
  const [storageAvailable, setStorageAvailable] = useState(true);
  
  // Fetch dictionary quiz if needed
  const {
    data: dictQuizData,
    isLoading: isDictLoading,
    isFetching: isDictFetching,
    isError: isDictError,
    error: dictQuizError,
    refetch: refetchDictQuiz
  } = useDictionaryQuiz(
    actualCategoryId,
    questionCount,
    'multiple_choice,type_answer',
    isDictionaryQuiz && !savedQuiz
  );
  
  const [questions, setQuestions] = useState<QuizQuestion[]>(savedQuiz?.questions ?? []);
  const [currentIndex, setCurrentIndex] = useState(savedQuiz?.currentIndex ?? 0);
  const [userAnswer, setUserAnswer] = useState(savedQuiz?.userAnswer ?? '');
  const [answerState, setAnswerState] = useState<AnswerState>(savedQuiz?.answerState ?? 'unanswered');
  const [results, setResults] = useState<QuizResumeResult[]>(savedQuiz?.results ?? []);
  const [showResults, setShowResults] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isRestarting, setIsRestarting] = useState(false);
  const [pendingQuizResult, setPendingQuizResult] = useState<SaveQuizResultParams | null>(null);
  const [isSavingResult, setIsSavingResult] = useState(false);
  const [resultSaveFailed, setResultSaveFailed] = useState(false);

  const initializedAttemptRef = useRef(false);
  if (!initializedAttemptRef.current) {
    if (savedQuiz) {
      startTimeRef.current = savedQuiz.startedAt;
      clientAttemptIdRef.current = savedQuiz.attemptId;
    }
    initializedAttemptRef.current = true;
  }
  useEffect(() => {
    if (!categoryId || !questions.length || showResults && !pendingQuizResult) return;
    setStorageAvailable(saveStandaloneQuiz(ownerId, categoryId, questionCount, {
      version: 1, questions, currentIndex, results, userAnswer, answerState,
      attemptId: clientAttemptIdRef.current, startedAt: startTimeRef.current, updatedAt: Date.now(),
    }));
    // These questions are open, so the next start is a new one.
    if (startRef.current) forgetQuizStart(ownerId, categoryId, questionCount, startRef.current.id);
    startRef.current = null;
  }, [ownerId, categoryId, questionCount, questions, currentIndex, results, userAnswer, answerState, showResults, pendingQuizResult]);

  const category = !isDictionaryQuiz && categoryId ? getQuizCategory(categoryId) : undefined;
  const curatedTopic = !isDictionaryQuiz
    ? ALL_TOPICS.find((topic) => topic.quizCategory === categoryId)
    : undefined;
  const curatedTrustCategory = curatedTopic?.flashcardCategory ?? categoryId ?? '';
  const topicReturn = curatedTopic
    ? readTopicReturn(searchParams.toString(), curatedTopic.id)
    : null;
  const learningContext = curatedTopic
    ? readLearningContext(searchParams.toString())
    : null;
  const validatedLearningContext = learningContext?.topicId === curatedTopic?.id
    ? learningContext
    : null;
  const learningReturn = validatedLearningContext
    ? getLearningReturn(validatedLearningContext)
    : null;
  const quizReturnTo = learningReturn?.to ?? topicReturn?.to ?? '/quiz';
  const quizReturnLabel = learningReturn?.label ?? topicReturn?.label ?? 'Back to quizzes';
  const contentTrust = isDictionaryQuiz
    ? questions[currentIndex]?.trust ?? dictQuizData?.trust ?? DICTIONARY_CONTENT_TRUST
    : getLessonTrust(curatedTrustCategory);

  // Browser warning when leaving mid-quiz
  const isQuizInProgress = questions.length > 0 && results.length > 0 && !showResults;
  const isResultNavigationBlocked = pendingQuizResult !== null;
  const blockedNavigationCount = usePendingNavigationBlocker(isResultNavigationBlocked);
  
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if ((isQuizInProgress && !storageAvailable) || isResultNavigationBlocked) {
        e.preventDefault();
        e.returnValue = ''; // Required for Chrome
        return '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isQuizInProgress, isResultNavigationBlocked, storageAvailable]);
  const categoryTitle = isDictionaryQuiz ? dictQuizData?.category ?? actualCategoryId : category?.title;

  /** Whether the server lets this quiz open. It throws when the answer is lost; asking again is then the same start. */
  const askToStart = async (canJoin: boolean, secondAsk = false): Promise<boolean> => {
    const category = categoryId ?? '';
    const waiting = unopenedQuizStart(ownerId, category, questionCount);
    // A stored start that is gone has been used by another tab, so this page needs its own.
    const unanswered = waiting ? { id: waiting, stored: true } : startRef.current?.stored ? null : startRef.current;
    // An unanswered start may be the one that used the last quiz of the day, so only the server can tell.
    if (!unanswered && !canUse('quiz')) return false;
    const sent = unanswered ?? newQuizStart(ownerId, category, questionCount);
    startRef.current = sent;
    const { success } = await reserveUse('quiz', sent.id);
    // The page lets a paid plan through itself, in case the server couldn't tell.
    if (success || subscription?.is_premium) {
      const usedElsewhere = sent.stored && unopenedQuizStart(ownerId, category, questionCount) !== sent.id;
      return usedElsewhere && !secondAsk && !(canJoin && loadSaved()) ? askToStart(canJoin, true) : true;
    }
    forgetQuizStart(ownerId, category, questionCount, sent.id);
    startRef.current = null;
    return false;
  };

  const startQuiz = async () => {
    if (requestPendingRef.current) return;
    requestPendingRef.current = true;
    setIsStarting(true);
    try {
      // Another tab may have opened this quiz since the page loaded, or while the server answered.
      if (loadSaved()) { onJoinSaved(); return; }
      const allowed = await askToStart(true);
      if (allowed && loadSaved()) { onJoinSaved(); return; }
      setQuizError(null);
      if (!allowed) {
        // Not marked as checked, so closing the offer doesn't open the quiz.
        setShowUpgradePrompt(true);
        return;
      }
      startTimeRef.current = Date.now();
      setUsageChecked(true);
    } catch (error) {
      // The quiz stays closed until a start is approved.
      console.error('Failed to check quiz usage:', error);
      setQuizError('We could not start the quiz right now. Please try again.');
    } finally {
      requestPendingRef.current = false;
      setIsStarting(false);
    }
  };

  const handleRestart = async () => {
    if (requestPendingRef.current) return;

    requestPendingRef.current = true;
    setIsRestarting(true);

    try {
      if (categoryId) clearStandaloneQuiz(ownerId, categoryId, questionCount, clientAttemptIdRef.current);
      // Check usage limits before restarting
      if (isSignedIn && !restartApprovedRef.current) {
        try {
          if (!await askToStart(false)) {
            setShowUpgradePrompt(true);
            return;
          }
        } catch (error) {
          console.error('Failed to restart quiz:', error);
          setQuizError('We could not restart the quiz right now. Please try again.');
          return;
        }
        restartApprovedRef.current = true;
      }

      if (isDictionaryQuiz) {
        // Refetch new random questions for dictionary quiz
        const result = await refetchDictQuiz();
        if (result.error) {
          console.error('Failed to fetch new dictionary quiz questions:', result.error);
          setQuizError('We could not load new quiz questions right now. Please try again.');
          return;
        }
        // Put them in directly: a resumed quiz doesn't watch for new ones.
        if (result.data) setQuestions(result.data.questions.map(convertDictionaryQuestion));
      } else if (category) {
        setQuestions(shuffleQuestions(category.questions));
      }

      restartApprovedRef.current = false;
      setQuizError(null);
      setCurrentIndex(0);
      setUserAnswer('');
      setAnswerState('unanswered');
      setResults([]);
      setShowResults(false);
      setShowHint(false);
      setPendingQuizResult(null);
      setResultSaveFailed(false);
      clientAttemptIdRef.current = createClientAttemptId();
      startTimeRef.current = Date.now(); // Reset timer
    } finally {
      requestPendingRef.current = false;
      setIsRestarting(false);
    }
  };

  // Check usage limits on mount (wait for data to load first)
  useEffect(() => {
    if (subscriptionLoading || usageCheckRef.current) return;
    if (savedQuiz || !isSignedIn) {
      if (savedQuiz) usageCheckRef.current = true;
      setUsageChecked(true);
      return;
    }
    // An address with no quiz says so, and uses nothing up. A dictionary quiz is known once its questions arrive.
    if (isDictionaryQuiz ? !dictQuizData?.questions.length : !category) return;
    // Never cleared: startQuiz changes on every render, so clearing this after
    // a failure would send the request again and again.
    usageCheckRef.current = true;
    void startQuiz();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn, subscriptionLoading, savedQuiz, category, isDictionaryQuiz, dictQuizData]);

  // Initialize questions for curated quiz
  useEffect(() => {
    if (!savedQuiz && category && !isDictionaryQuiz && usageChecked && !showUpgradePrompt) {
      setQuestions(shuffleQuestions(category.questions));
    }
  }, [category, isDictionaryQuiz, usageChecked, showUpgradePrompt, savedQuiz]);

  // Initialize questions for dictionary quiz
  useEffect(() => {
    if (!savedQuiz && isDictionaryQuiz && dictQuizData?.questions && usageChecked && !showUpgradePrompt) {
      const converted = dictQuizData.questions.map(convertDictionaryQuestion);
      setQuestions(converted);
    }
  }, [isDictionaryQuiz, dictQuizData, usageChecked, showUpgradePrompt, savedQuiz]);

  // Orient keyboard readers to each new question; input follows in tab order.
  useEffect(() => {
    questionRef.current?.focus();
  }, [currentIndex, questions.length, showResults]);

  // Show upgrade prompt FIRST (before any early returns)
  if (showUpgradePrompt) {
    return (
      <div className="min-h-screen bg-cream-50 dark:bg-brown-950 flex items-center justify-center">
        <UpgradePrompt
          feature="quiz"
          onClose={() => {
            setShowUpgradePrompt(false);
            navigate(quizReturnTo, { replace: true });
          }}
          usageCount={getCount('quiz')}
          usageLimit={getLimit('quiz')}
        />
      </div>
    );
  }

  if (quizError) {
    return (
      <div className="min-h-screen bg-cream-50 dark:bg-brown-950 flex items-center justify-center px-4">
        <div className="max-w-md text-center bg-white dark:bg-brown-900 rounded-2xl p-6">
          <h1 className="text-lg font-semibold text-brown-800 dark:text-cream-100 mb-2">
            Quiz temporarily unavailable
          </h1>
          <p className="text-brown-600 dark:text-brown-300 mb-4">{quizError}</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => void (usageChecked ? handleRestart() : startQuiz())}
              disabled={isStarting || isRestarting}
              className="pressable min-h-11 flex-1 rounded-xl bg-action px-4 py-3 font-semibold text-white"
            >
              {isStarting || isRestarting ? 'Trying again...' : 'Try again'}
            </button>
            <Link
              to={quizReturnTo}
              className="pressable inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border-2 border-coral-200 bg-white px-4 py-3 font-semibold text-brown-800 dark:bg-brown-700 dark:text-cream-100"
            >
              {quizReturnLabel}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Loading state for dictionary quiz
  if (isDictionaryQuiz && isDictLoading && !savedQuiz) {
    return (
      <main className="min-h-screen bg-surface"><h1 className="sr-only">Generating quiz questions</h1><PageLoading label="Generating quiz questions…" className="min-h-[80vh]" /></main>
    );
  }

  if (isDictionaryQuiz && isDictError && !savedQuiz) {
    return (
      <div className="min-h-screen bg-cream-50 dark:bg-brown-950 flex items-center justify-center px-4">
        <div className="max-w-md text-center bg-white dark:bg-brown-900 rounded-2xl p-6">
          <h1 className="text-lg font-semibold text-brown-800 dark:text-cream-100 mb-2">
            We couldn't load this quiz
          </h1>
          <p className="text-brown-600 dark:text-brown-300 mb-4">
            {dictQuizError instanceof Error ? dictQuizError.message : 'Please try again in a moment.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => void refetchDictQuiz()}
              disabled={isDictFetching}
              className="flex-1 px-4 py-3 bg-action text-white rounded-xl font-semibold"
            >
              {isDictFetching ? 'Retrying...' : 'Try Again'}
            </button>
            <Link replace
              to="/quiz"
              className="flex-1 px-4 py-3 bg-white dark:bg-brown-700 text-brown-800 dark:text-cream-100 rounded-xl font-semibold border-2 border-coral-200"
            >
              Back to Quiz List
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Not found state
  if (!isDictionaryQuiz && !category) {
    return (
      <div className="min-h-screen bg-cream-50 dark:bg-brown-950 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-brown-600 dark:text-brown-300 mb-4">Quiz not found</h1>
          <Link replace to="/quiz" className="text-coral-700 hover:underline">
            Back to Quiz List
          </Link>
        </div>
      </div>
    );
  }

  // No questions yet (but not at limit - show loading)
  const nothingToAsk = isDictionaryQuiz && dictQuizData?.questions.length === 0;
  if (questions.length === 0 && !usageChecked && !nothingToAsk) {
    return (
      <main className="min-h-screen bg-surface"><h1 className="sr-only">Loading questions</h1><PageLoading label="Loading questions…" className="min-h-[80vh]" /></main>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="min-h-screen bg-cream-50 dark:bg-brown-950 flex items-center justify-center px-4">
        <div className="max-w-md text-center bg-white dark:bg-brown-900 rounded-2xl p-6">
          <h1 className="text-lg font-semibold text-brown-800 dark:text-cream-100 mb-2">
            No quiz questions available
          </h1>
          <p className="text-brown-600 dark:text-brown-300 mb-4">
            Please try a different quiz or come back in a moment.
          </p>
          <Link replace
            to="/quiz"
            className="pressable inline-flex items-center justify-center px-4 py-3 bg-action text-white rounded-xl font-semibold"
          >
            Back to Quiz List
          </Link>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  const isResumed = savedQuiz?.attemptId === clientAttemptIdRef.current; // Not after a restart
  const progress = ((currentIndex + 1) / questions.length) * 100;
  // Close answers are neither right nor wrong, so they stay out of the score.
  const scoredResults = results.filter(result => !result.isClose);
  const closeCount = results.length - scoredResults.length;
  const correctCount = scoredResults.filter(result => result.isCorrect).length;
  const scorePercent = scoredResults.length ? Math.round((correctCount / scoredResults.length) * 100) : null;

  const handleAnswer = (answer: string) => {
    if (answerState !== 'unanswered') return;
    
    const verdict = judgeAnswer(currentQuestion, answer);
    setUserAnswer(answer);
    setAnswerState(verdict);
    setResults([...results, {
      question: currentQuestion, userAnswer: answer, isCorrect: verdict === 'correct', ...(verdict === 'close' ? { isClose: true } : {}),
    }]);
  };

  // "I don't know" - marks as incorrect and shows the answer
  const handleDontKnow = () => {
    if (answerState !== 'unanswered') return;
    
    setUserAnswer("I don't know");
    setAnswerState('incorrect');
    setResults([...results, { question: currentQuestion, userAnswer: "I don't know", isCorrect: false }]);
  };

  const persistQuizResult = async (payload: SaveQuizResultParams) => {
    setPendingQuizResult(payload);
    setIsSavingResult(true);
    setResultSaveFailed(false);
    try {
      await saveQuizResultMutation.mutateAsync(payload);
      setPendingQuizResult(null);
      if (categoryId) clearStandaloneQuiz(ownerId, categoryId, questionCount, clientAttemptIdRef.current);
      completeStep();
    } catch (error) {
      console.warn('Failed to save quiz result:', error);
      setResultSaveFailed(true);
    } finally {
      setIsSavingResult(false);
    }
  };

  const handleNext = async () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setUserAnswer('');
      setAnswerState('unanswered');
      setShowHint(false);
    } else {
      // Quiz finished - save results
      // When every answer was close there is no score to keep.
      if (categoryId && categoryTitle && scoredResults.length > 0) {
        const finalScore = correctCount;
        const timeSpent = Math.round((Date.now() - startTimeRef.current) / 1000);
        
        // Always save to localStorage (works offline)
        saveQuizAttempt(categoryId, finalScore, scoredResults.length);
        
        // If signed in, also save to database with individual answers
        if (isSignedIn) {
          // Convert results to answer format for API
          const answers = scoredResults.map(r => ({
            question_id: r.question.id,
            question_text: r.question.question,
            question_type: r.question.type,
            user_answer: r.userAnswer,
            correct_answer: r.question.correctAnswer,
            is_correct: r.isCorrect,
            explanation: r.question.explanation,
            concept_id: isDictionaryQuiz
              ? undefined
              : (getQuestionConceptId(r.question.id) ?? getHistoricalQuestionConceptId(r.question.id)),
          }));
          
          const payload: SaveQuizResultParams = {
            category_id: categoryId,
            category_title: categoryTitle,
            score: finalScore,
            total: scoredResults.length,
            time_spent_seconds: timeSpent,
            answers,
            client_attempt_id: clientAttemptIdRef.current,
            ...((validatedLearningContext || topicReturn) && curatedTopic ? {
              learning_context: {
                topic_id: curatedTopic.id,
                source: validatedLearningContext?.source ?? 'topic' as const,
              },
            } : {}),
          };
          setShowResults(true);
          await persistQuizResult(payload);
          return;
        }
      }
      setShowResults(true);
      if (categoryId) clearStandaloneQuiz(ownerId, categoryId, questionCount, clientAttemptIdRef.current);
      completeStep();
    }
  };

  const confirmQuizExit = (): boolean => {
    if (isResultNavigationBlocked) return false;
    if (results.length > 0) {
      return window.confirm(
        'Are you sure you want to leave? Your quiz progress will be lost.'
      );
    }
    return true;
  };

  // Handle back navigation with confirmation if quiz is in progress
  const handleBack = () => {
    if (confirmQuizExit()) navigate(quizReturnTo, { replace: true });
  };

  const handleResultsBack = () => {
    if (isResultNavigationBlocked) return;
    navigate(quizReturnTo, { replace: true });
  };

  // Results Screen
  if (showResults) {
    return (
      <LearnerPageShell>
        <LearnerPageHeader title="Quiz complete" subtitle={categoryTitle || 'Your results'} icon={Trophy} backTo={quizReturnTo} backLabel={quizReturnLabel} onBack={isResultNavigationBlocked || learningReturn || topicReturn ? handleResultsBack : undefined} maxWidthClassName="max-w-2xl" />

        <main className="learner-reading max-w-2xl mx-auto px-4 py-6">
          {/* Score Card */}
          <div className={`mb-6 rounded-2xl border p-6 text-center ${
            (scorePercent ?? 0) >= 80 
              ? 'border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-950/40'
              : (scorePercent ?? 0) >= 60
              ? 'border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40'
              : 'border-coral-200 bg-coral-50'
          }`}>
            <Trophy className={`w-16 h-16 mx-auto mb-4 ${
              (scorePercent ?? 0) >= 80 
                ? 'text-green-600 dark:text-green-400'
                : (scorePercent ?? 0) >= 60
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-red-600 dark:text-red-400'
            }`} />
            <h2 className="text-3xl font-bold text-brown-800 dark:text-cream-100 mb-2">
              {scorePercent === null ? 'No score this time' : `${scorePercent}%`}
            </h2>
            {scorePercent !== null && (
              <p className="text-lg text-brown-700 dark:text-brown-100">
                {correctCount} out of {scoredResults.length} correct
              </p>
            )}
            {closeCount > 0 && (
              <p className="mt-1 text-base text-brown-700 dark:text-brown-100">
                {closeCount === 1 ? '1 close answer is' : `${closeCount} close answers are`} not scored.
              </p>
            )}
            <p className="text-sm text-brown-600 dark:text-brown-300 mt-2">
              {(scorePercent ?? 0) >= 80 
                ? 'Excellent work on this set.'
                : (scorePercent ?? 0) >= 60
                ? 'Good work. Keep practicing.'
                : 'Keep learning. Another round will help.'}
            </p>
          </div>

          {/* Review Answers */}
          <div className="bg-white dark:bg-brown-900 rounded-2xl p-4 mb-6">
            <h3 className="font-semibold text-brown-800 dark:text-cream-100 mb-4">
              Review Your Answers
            </h3>
            <div className="space-y-3">
              {results.map((result, idx) => (
                <div 
                  key={idx}
                  className={`p-3 rounded-xl ${
                    REVIEW_CLASS[verdictOf(result)]
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <VerdictIcon verdict={verdictOf(result)} className="mt-0.5 h-5 w-5 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-brown-800 dark:text-cream-100">
                        {result.question.question}
                      </p>
                      {!result.isCorrect && (
                        <p className={`text-xs mt-1 ${result.isClose ? 'text-amber-800 dark:text-amber-300' : 'text-red-600 dark:text-red-400'}`}>
                          Your answer: {result.userAnswer}{result.isClose && ' (close, not scored)'}
                        </p>
                      )}
                      <p className="text-xs text-green-600 dark:text-green-400 mt-1">
                        Correct: {result.question.correctAnswer}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Actions */}
          {pendingQuizResult && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-left text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100"
            >
              <p className="font-semibold">
                {blockedNavigationCount > 0 && 'Navigation paused. '}
                {resultSaveFailed
                  ? 'Quiz result has not saved yet.'
                  : 'Saving your quiz result…'}
              </p>
              {resultSaveFailed && (
                <button
                  type="button"
                  onClick={() => void persistQuizResult(pendingQuizResult)}
                  disabled={isSavingResult}
                  className="mt-3 inline-flex min-h-11 items-center justify-center rounded-lg bg-amber-700 px-4 py-2 font-semibold text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSavingResult ? 'Saving…' : 'Retry saving quiz result'}
                </button>
              )}
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={handleRestart}
              disabled={isRestarting || isSavingResult || Boolean(pendingQuizResult)}
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-action px-6 py-3 font-semibold text-white hover:bg-action-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RotateCcw className="w-5 h-5" />
              {isRestarting ? 'Loading...' : isDictionaryQuiz ? 'New Questions' : 'Try Again'}
            </button>
            {isResultNavigationBlocked ? (
              <button
                type="button"
                disabled
                className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-white dark:bg-brown-700 text-brown-800 dark:text-cream-100 rounded-xl font-semibold border-2 border-coral-200 transition-colors cursor-not-allowed opacity-60"
              >
                Other Quizzes
              </button>
            ) : (
              <Link replace
                to="/quiz"
                className="pressable flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-white dark:bg-brown-700 text-brown-800 dark:text-cream-100 rounded-xl font-semibold border-2 border-coral-200 hover:bg-coral-50 dark:hover:bg-brown-600 transition-colors"
              >
                Other Quizzes
              </Link>
            )}
          </div>
          
          {/* Dictionary mode hint OR Try Dictionary Mode button */}
          {isDictionaryQuiz ? (
            <p className="text-center text-sm text-brown-600 dark:text-brown-300 mt-4">
              Dictionary quizzes generate new random questions each time!
            </p>
          ) : (
            <div className="mt-6 p-4 bg-teal-50 dark:bg-teal-900/20 rounded-xl border border-teal-200 dark:border-teal-800">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-teal-700 dark:text-teal-300">
                  <BookOpen className="w-5 h-5" />
                  <span className="text-sm font-medium">Want more practice?</span>
                </div>
                {isResultNavigationBlocked ? (
                  <button
                    type="button"
                    disabled
                    className="flex items-center gap-2 px-4 py-2 bg-teal-700 text-white rounded-lg text-sm font-semibold transition-colors cursor-not-allowed opacity-60"
                  >
                    Try Dictionary Mode
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <Link
                    to={`/quiz/dict-${actualCategoryId}`}
                    className="flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-sm font-semibold transition-colors"
                  >
                    Try Dictionary Mode
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                )}
              </div>
              <p className="text-xs text-teal-700 dark:text-teal-400 mt-2 text-center sm:text-left">
                New questions each time, from the published dictionary
              </p>
            </div>
          )}
        </main>
      </LearnerPageShell>
    );
  }

  // Quiz Screen
  return (
    <LearnerPageShell className="flex flex-col">
      <LearnerPageHeader
        title={categoryTitle || 'Quiz'}
        subtitle={`${isDictionaryQuiz ? 'Dictionary quiz' : 'Guided quiz'} · Question ${currentIndex + 1} of ${questions.length}`}
        icon={Brain}
        backTo={quizReturnTo}
        backLabel={learningReturn?.label ?? (topicReturn ? `Leave quiz and return to ${curatedTopic?.title}` : 'Leave quiz')}
        onBack={handleBack}
        maxWidthClassName="max-w-2xl"
        below={(
          <div className="flex items-center gap-3">
            <LearnerProgress value={progress} label="Quiz progress" className="flex-1" />
            <span className="text-xs font-semibold text-brown-500 dark:text-brown-300">{currentIndex + 1} / {questions.length}</span>
          </div>
        )}
      />

      {/* Question Content - scrollable area */}
      <main className="learner-reading flex-1 overflow-y-auto overscroll-y-contain">
        <div className="max-w-2xl mx-auto w-full px-4 py-4 sm:py-6 pb-safe">
        <p role="status" className="mb-3 text-xs text-brown-600 dark:text-brown-300">{storageAvailable ? isResumed ? 'Resumed your quiz on this browser.' : 'Your quiz resumes on this browser if you leave.' : 'Browser storage is unavailable. Keep this quiz open to retain your progress.'}</p>
        <ContentTrustNote trust={contentTrust} className="mb-4" compact />
        {currentQuestion && (
          <>
            {/* Question */}
            <div className="bg-white dark:bg-brown-900 rounded-2xl p-4 sm:p-6 mb-4 sm:mb-6">
              <div className="flex items-center gap-2 mb-2 sm:mb-4">
                <Brain className="w-4 h-4 sm:w-5 sm:h-5 text-coral-700" />
                <span className="text-sm font-semibold text-brown-500 dark:text-brown-300">
                  {currentQuestion.type === 'multiple_choice' ? 'Multiple choice' :
                   currentQuestion.type === 'type_answer' ? 'Type your answer' : 'Fill in the blank'}
                </span>
              </div>
              <div className="flex flex-col items-start gap-3">
                <h2 id="quiz-question" ref={questionRef} tabIndex={-1} className="text-lg sm:text-2xl font-bold text-brown-800 dark:text-cream-100 leading-snug sm:leading-relaxed flex-1">
                {currentQuestion.question}
              </h2>
                <PronunciationButton key={currentQuestion.id} text={currentQuestion.question} label="Hear it" showLabel />
              </div>
              
              <p id="quiz-instructions" className="mt-3 text-base text-muted">{currentQuestion.type === 'multiple_choice' ? 'Choose one answer to check it immediately.' : 'Type your answer and submit it, or choose “I don’t know”.'}</p>
              <TTSDisclaimer variant="inline" className="mt-3 !text-amber-800 dark:!text-amber-200" />
              <p className="mt-3 text-base text-muted">Ask a grown-up to read this with you if audio is unavailable.</p>
              <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">{answerState === 'unanswered' ? '' : answerState === 'correct' ? 'Correct.' : answerState === 'close' ? `Close, so this one isn't scored. The answer here is ${currentQuestion.correctAnswer}` : `Incorrect. Correct answer: ${currentQuestion.correctAnswer}`}</p>
              {/* Hint - Show automatically for type_answer and fill_blank, toggle for multiple_choice */}
              {currentQuestion.hint && answerState === 'unanswered' && (
                currentQuestion.type === 'multiple_choice' ? (
                  // For multiple choice: show toggle button
                  <>
                    <button
                      onClick={() => setShowHint(!showHint)}
                      aria-expanded={showHint}
                      aria-controls="quiz-hint"
                      className="mt-4 min-h-11 flex items-center gap-2 text-base text-amber-700 dark:text-amber-300 hover:underline"
                    >
                      <Lightbulb className="w-4 h-4" />
                      {showHint ? 'Hide hint' : 'Need a hint?'}
                    </button>
                    {showHint && (
                      <div id="quiz-hint" className="mt-2 text-base text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 rounded-lg">
                        {currentQuestion.hint}
                        <PronunciationButton text={currentQuestion.hint} label="Hear it" showLabel />
                      </div>
                    )}
                  </>
                ) : (
                  // For type_answer and fill_blank: show hint automatically
                  <div className="mt-4 flex items-start gap-2 text-sm text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-800">
                    <Lightbulb className="w-5 h-5 flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-medium">Hint:</span> {currentQuestion.hint}
                      <PronunciationButton text={currentQuestion.hint} label="Hear it" showLabel />
                    </div>
                  </div>
                )
              )}
            </div>

            {/* Answer Options */}
            <div>
              {currentQuestion.type === 'multiple_choice' && currentQuestion.options && (
                <div role="group" aria-labelledby="quiz-question" aria-describedby="quiz-instructions" className="grid grid-cols-1 gap-2 sm:gap-3">
                  {currentQuestion.options.map((option, idx) => {
                    const isSelected = userAnswer === option;
                    const isCorrectOption = option === currentQuestion.correctAnswer;
                    
                    let buttonClass = 'bg-white dark:bg-brown-900 border-2 border-cream-200 dark:border-brown-700 hover:border-coral-400';
                    
                    if (answerState !== 'unanswered') {
                      if (isCorrectOption) {
                        buttonClass = 'bg-green-100 dark:bg-green-900/30 border-2 border-green-500';
                      } else if (isSelected && !isCorrectOption) {
                        buttonClass = 'bg-red-100 dark:bg-red-900/30 border-2 border-red-500';
                      } else {
                        buttonClass = 'bg-white dark:bg-brown-900 border-2 border-cream-200 dark:border-brown-700 opacity-50';
                      }
                    }
                    
                    return (
                      <div key={idx} className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => handleAnswer(option)}
                          aria-pressed={isSelected}
                          disabled={answerState !== 'unanswered'}
                          className={`selectable min-h-12 flex-1 rounded-xl p-3 text-left transition-colors sm:p-4 ${buttonClass}`}
                        >
                          <div className="flex items-center gap-2 sm:gap-3">
                          <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-coral-100 flex items-center justify-center text-sm font-bold text-coral-700 flex-shrink-0">
                            {String.fromCharCode(65 + idx)}
                          </span>
                          <span className="min-w-0 flex-1 text-base font-medium text-brown-800 dark:text-cream-100 sm:text-base">
                            {option}
                          </span>
                          {answerState !== 'unanswered' && isCorrectOption && (
                            <Check className="w-5 h-5 text-green-600 dark:text-green-400 flex-shrink-0" />
                          )}
                          {answerState !== 'unanswered' && isSelected && !isCorrectOption && (
                            <X className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0" />
                          )}
                          </div>
                        </button>
                        <PronunciationButton key={`${currentQuestion.id}:${idx}`} text={option} label="Hear it" showLabel />
                      </div>
                    );
                  })}
                </div>
              )}

              {(currentQuestion.type === 'type_answer' || currentQuestion.type === 'fill_blank') && (
                <div className="space-y-4">
                  <div className="relative">
                    <input
                      ref={inputRef}
                      aria-labelledby="quiz-question"
                      aria-describedby="quiz-instructions"
                      type="text"
                      value={userAnswer}
                      onChange={(e) => setUserAnswer(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && userAnswer.trim() && answerState === 'unanswered') {
                          handleAnswer(userAnswer);
                        }
                      }}
                      disabled={answerState !== 'unanswered'}
                      placeholder="Type your answer..."
                      className={`w-full px-4 py-4 text-lg rounded-xl border-2 transition-colors ${
                        ANSWER_FIELD_CLASS[answerState]
                      } text-brown-800 dark:text-cream-100 placeholder-brown-600 dark:placeholder-brown-200 outline-none`}
                    />
                    {answerState !== 'unanswered' && (
                      <div className="absolute right-4 top-1/2 -translate-y-1/2">
                        <VerdictIcon verdict={answerState} className="h-6 w-6" />
                      </div>
                    )}
                  </div>
                  
                  {answerState === 'unanswered' && (
                    <div className="flex flex-col sm:flex-row gap-3">
                      <button
                        onClick={() => handleAnswer(userAnswer)}
                        disabled={!userAnswer.trim()}
                        className="min-h-12 flex-1 rounded-xl bg-action py-3 font-semibold text-white hover:bg-action-hover disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Submit Answer
                      </button>
                      <button
                        onClick={handleDontKnow}
                        className="flex items-center justify-center gap-2 px-4 py-3 bg-gray-100 dark:bg-brown-700 text-brown-600 dark:text-brown-100 rounded-xl font-medium hover:bg-gray-200 dark:hover:bg-brown-600 transition-colors"
                      >
                        <HelpCircle className="w-5 h-5" />
                        I don't know
                      </button>
                    </div>
                  )}

                  {answerState === 'close' && (
                    <p className="text-base text-center text-amber-800 dark:text-amber-300">
                      Close, so this one isn't scored. The answer here is <strong>{currentQuestion.correctAnswer}</strong>.
                    </p>
                  )}
                  {answerState === 'incorrect' && (
                    <p className="text-base text-center text-green-700 dark:text-green-400">
                      Correct answer: <strong>{currentQuestion.correctAnswer}</strong>
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Explanation & Next Button */}
            {answerState !== 'unanswered' && (
              <div className="mt-4 sm:mt-6 space-y-3 sm:space-y-4">
                {currentQuestion.explanation && (
                  <div className={`p-3 sm:p-4 rounded-xl ${
                    answerState === 'correct'
                      ? 'bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800'
                      : 'bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800'
                  }`}>
                    <p className="text-sm text-brown-700 dark:text-brown-100">
                      {currentQuestion.explanation}
                    </p>
                    <PronunciationButton text={currentQuestion.explanation} label="Hear it" showLabel />
                  </div>
                )}
                {currentQuestion.wordId && (
                  <Link
                    onClick={(event) => {
                      if (!confirmQuizExit()) event.preventDefault();
                    }}
                    to={appRoutes.word(currentQuestion.wordId, {
                      returnTo: currentAppPath(
                        location.pathname,
                        location.search,
                        location.hash,
                      ),
                    })}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-coral-700 hover:bg-coral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-500"
                  >
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                    Open dictionary entry
                  </Link>
                )}
                
                <button
                  onClick={handleNext}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-action py-3 font-semibold text-white hover:bg-action-hover sm:py-4"
                >
                  {currentIndex < questions.length - 1 ? (
                    <>
                      Next Question
                      <ChevronRight className="w-5 h-5" />
                    </>
                  ) : (
                    <>
                      See Results
                      <Trophy className="w-5 h-5" />
                    </>
                  )}
                </button>
              </div>
            )}
          </>
        )}
        </div>
      </main>
    </LearnerPageShell>
  );
}
