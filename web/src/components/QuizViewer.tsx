import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, BookOpen, RotateCcw } from 'lucide-react';
import { useUser } from '@clerk/clerk-react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getQuestionConceptId } from '../data/conceptEvidence';
import { DICTIONARY_CONTENT_TRUST, getLessonTrust } from '../data/contentTrust';
import { getHistoricalQuestionConceptId } from '../data/historicalQuizQuestions';
import { ALL_TOPICS } from '../data/learningPath';
import { getQuizCategory, judgeAnswer, shuffleQuestions, type AnswerVerdict, type QuizQuestion } from '../data/quizData';
import { usePendingNavigationBlocker } from '../hooks/usePendingNavigationBlocker';
import { useSaveQuizResult, type SaveQuizResultParams } from '../hooks/useQuizQuery';
import { inSeconds, useOpenTime } from '../hooks/useOpenTime';
import { useSubscription } from '../hooks/useSubscription';
import { useTodaySessionProgress } from '../hooks/useTodaySession';
import { useDictionaryQuiz, type DictionaryQuizQuestion } from '../hooks/useVocabularyQuery';
import { createClientAttemptId } from '../lib/clientAttemptId';
import { getLearningReturn, readLearningContext } from '../lib/lessonPractice';
import { saveQuizAttempt } from '../lib/quizLocalStats';
import { appRoutes, currentAppPath } from '../lib/routes';
import { DONT_KNOW, notScored, plainQuestions } from '../lib/quizWords';
import { askedNow, clearStandaloneQuiz, forgetQuizStart, keepQuizTime, loadStandaloneQuiz, newQuizStart, saveStandaloneQuiz, unopenedQuizStart, verdictOf, type QuizResumeResult } from '../lib/standaloneQuizResume';
import { readTopicReturn } from '../lib/topicReturn';
import { Button } from './Button';
import { ContentTrustNote } from './ContentTrustNote';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { LearnerProgress } from './LearnerProgress';
import { PageLoading, PageNotice } from './PageState';
import { dictionaryQuizFor, quizSpot, Spot } from './SpotArt';
import { mainAction, secondAction, thirdAction } from './study/DeckFinished';
import { QuestionPanel } from './study/QuestionPanel';
import { QuizScore } from './study/QuizScore';
import { UpgradePrompt } from './UpgradePrompt';

type AnswerState = 'unanswered' | AnswerVerdict;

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
  const { isSignedIn, user } = useUser();
  const ownerId = user?.id ?? 'guest';
  const { completeStep } = useTodaySessionProgress();
  const saveQuizResultMutation = useSaveQuizResult();
  const clientAttemptIdRef = useRef(createClientAttemptId());
  const { canUse, reserveUse, hasOwnPremium, getCount, getLimit, isLoading: subscriptionLoading } = useSubscription();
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
  const loadSaved = () => loadStandaloneQuiz(ownerId, categoryId ?? '', questionCount, categoryId ? askedNow(categoryId) : undefined);
  const [savedQuiz] = useState(loadSaved);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const startTimeRef = useRef(savedQuiz?.startedAt ?? Date.now());
  const openTime = useOpenTime(savedQuiz ? savedQuiz.spentMs ?? null : 0, true, spentMs => {
    if (categoryId && !showResults) keepQuizTime(ownerId, categoryId, questionCount, clientAttemptIdRef.current, spentMs);
  });
  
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
  const [isStarting, setIsStarting] = useState(false);
  const [isRestarting, setIsRestarting] = useState(false);
  const [pendingQuizResult, setPendingQuizResult] = useState<SaveQuizResultParams | null>(null);
  const [isSavingResult, setIsSavingResult] = useState(false);
  const [resultSaveFailed, setResultSaveFailed] = useState(false);
  const [resultSaved, setResultSaved] = useState(false); // Only once the server has it
  const [keptInstead, setKeptInstead] = useState<{ score: number; total: number } | null>(null); // Another tab finished this quiz first, with this score
  const [resultWasRefused, setResultWasRefused] = useState(false); // Its box keeps its place while the result is sent again
  const sendingResultRef = useRef(false);
  const savedLineRef = useRef<HTMLParagraphElement>(null);
  // The retry button goes once the result is saved, so focus moves to the words that say so.
  useEffect(() => {
    const focused = document.activeElement;
    if (resultSaved && resultWasRefused && (!focused || focused === document.body || focused.closest('[data-retry]'))) savedLineRef.current?.focus({ preventScroll: true });
  }, [resultSaved, resultWasRefused]);

  const initializedAttemptRef = useRef(false);
  if (!initializedAttemptRef.current) {
    if (savedQuiz) clientAttemptIdRef.current = savedQuiz.attemptId;
    initializedAttemptRef.current = true;
  }

  const category = !isDictionaryQuiz && categoryId ? getQuizCategory(categoryId) : undefined;
  const categoryTitle = isDictionaryQuiz ? dictQuizData?.category ?? savedQuiz?.title ?? (actualCategoryId && actualCategoryId[0].toUpperCase() + actualCategoryId.slice(1)) : category?.title;
  const keptTitle = isDictionaryQuiz ? dictQuizData?.category ?? savedQuiz?.title : undefined;

  useEffect(() => {
    // The last answer was kept when it was checked. Storing a finished quiz again could bring it back after its result is saved.
    if (!categoryId || !questions.length || showResults) return;
    setStorageAvailable(saveStandaloneQuiz(ownerId, categoryId, questionCount, {
      version: 1, questions, currentIndex, results, userAnswer, answerState,
      attemptId: clientAttemptIdRef.current, startedAt: startTimeRef.current, updatedAt: Date.now(),
      spentMs: openTime.count() ?? undefined, title: keptTitle,
    }));
    // These questions are open, so the next start is a new one.
    if (startRef.current) forgetQuizStart(ownerId, categoryId, questionCount, startRef.current.id);
    startRef.current = null;
  }, [ownerId, categoryId, questionCount, questions, currentIndex, results, userAnswer, answerState, showResults, openTime, keptTitle]);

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
    if (success || hasOwnPremium) {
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
      openTime.restart();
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
      setPendingQuizResult(null);
      setResultSaveFailed(false);
      setResultSaved(false);
      setKeptInstead(null);
      setResultWasRefused(false);
      clientAttemptIdRef.current = createClientAttemptId();
      startTimeRef.current = Date.now();
      openTime.restart();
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

  // Show upgrade prompt FIRST (before any early returns)
  if (showUpgradePrompt) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface">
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

  /** Anything but a quiz: on its way, or why there is none. */
  const instead = (state: ReactNode) => (
    <LearnerPageShell>
      <LearnerPageHeader title={categoryTitle || 'Quiz'} backTo={quizReturnTo} backLabel={quizReturnLabel} maxWidthClassName={WIDE} />
      <main>{state}</main>
    </LearnerPageShell>
  );
  const toQuizzes = <Link replace to="/quiz" className="action-button action-secondary min-h-12">Back to quiz list</Link>;

  if (quizError) {
    return instead(
      <PageNotice alert title="Quiz temporarily unavailable" action={
        <Button size="large" onClick={() => void (usageChecked ? handleRestart() : startQuiz())} disabled={isStarting || isRestarting}>{isStarting || isRestarting ? 'Trying again...' : 'Try again'}</Button>
      }>{quizError}</PageNotice>,
    );
  }
  if (isDictionaryQuiz && isDictLoading && !savedQuiz) return instead(<PageLoading label="Making your questions…" className="min-h-[60vh]" />);
  if (isDictionaryQuiz && isDictError && !savedQuiz) {
    return instead(
      <PageNotice alert title="We couldn't load this quiz" action={<>
        <Button size="large" onClick={() => void refetchDictQuiz()} disabled={isDictFetching}>{isDictFetching ? 'Trying again...' : 'Try again'}</Button>{toQuizzes}
      </>}>{dictQuizError instanceof Error ? dictQuizError.message : 'Please try again in a moment.'}</PageNotice>,
    );
  }
  if (!isDictionaryQuiz && !category) return instead(<PageNotice title="Quiz not found" action={toQuizzes}>This address has no quiz. Choose another one.</PageNotice>);
  if (questions.length === 0) {
    const nothingToAsk = isDictionaryQuiz && dictQuizData?.questions.length === 0;
    if (!usageChecked && !nothingToAsk) return instead(<PageLoading label="Loading questions…" className="min-h-[60vh]" />);
    return instead(<PageNotice title="No quiz questions available" action={toQuizzes}>Please try a different quiz, or come back in a moment.</PageNotice>);
  }

  const currentQuestion = questions[currentIndex];
  const isResumed = savedQuiz?.attemptId === clientAttemptIdRef.current; // Not after a restart
  const progress = ((currentIndex + 1) / questions.length) * 100;
  // Close answers are neither right nor wrong, so they stay out of the score.
  const scoredResults = results.filter(result => !result.isClose);
  const closeCount = results.length - scoredResults.length;
  const correctCount = scoredResults.filter(result => result.isCorrect).length;
  const scorePercent = scoredResults.length ? Math.round((correctCount / scoredResults.length) * 100) : null;

  // "I don't know" counts as wrong and shows the answer.
  const handleCheck = (skipped: boolean) => {
    if (answerState !== 'unanswered') return;
    const answer = skipped ? DONT_KNOW : userAnswer;
    const verdict = skipped ? 'incorrect' : judgeAnswer(currentQuestion, answer);
    setUserAnswer(answer);
    setAnswerState(verdict);
    setResults([...results, {
      question: currentQuestion, userAnswer: answer, isCorrect: verdict === 'correct', ...(verdict === 'close' ? { isClose: true } : {}),
    }]);
  };

  const persistQuizResult = async (payload: SaveQuizResultParams) => {
    if (sendingResultRef.current) return;
    sendingResultRef.current = true;
    setPendingQuizResult(payload);
    setIsSavingResult(true);
    setResultSaveFailed(false);
    try {
      const kept = await saveQuizResultMutation.mutateAsync(payload);
      // One quiz has one result: the server answers with the first one it got.
      if (typeof kept?.score === 'number' && (kept.score !== payload.score || kept.total !== payload.total)) setKeptInstead({ score: kept.score, total: kept.total });
      setPendingQuizResult(null);
      setResultSaved(true);
      if (categoryId) clearStandaloneQuiz(ownerId, categoryId, questionCount, clientAttemptIdRef.current);
      completeStep();
    } catch (error) {
      console.warn('Failed to save quiz result:', error);
      setResultSaveFailed(true);
      setResultWasRefused(true);
    } finally {
      sendingResultRef.current = false;
      setIsSavingResult(false);
    }
  };

  const handleNext = async () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setUserAnswer('');
      setAnswerState('unanswered');
    } else {
      // Quiz finished - save results
      // When every answer was close there is no score to keep.
      if (categoryId && categoryTitle && scoredResults.length > 0) {
        const finalScore = correctCount;

        // Always save to localStorage (works offline)
        saveQuizAttempt(categoryId, finalScore, scoredResults.length);
        
        // If signed in, also save to database with individual answers
        if (isSignedIn) {
          // Convert results to answer format for API
          const answers = results.map(r => ({
            question_id: r.question.id,
            question_text: r.question.question,
            question_type: r.question.type,
            user_answer: r.userAnswer,
            correct_answer: r.question.correctAnswer,
            is_correct: r.isCorrect,
            ...(r.isClose ? { is_close: true as const } : {}),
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
            time_spent_seconds: inSeconds(openTime.count()),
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
        storageAvailable
          ? 'Leave this quiz? Your answers stay on this browser, so you can go on later.'
          : 'Are you sure you want to leave? Your quiz progress will be lost.'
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

  if (showResults) {
    const blocked = isResultNavigationBlocked;
    const returns = learningReturn ?? topicReturn;
    const cards = curatedTopic && `/flashcards/${curatedTopic.flashcardCategory}?type=curated`;
    const dictionaryQuiz = !isDictionaryQuiz && categoryId ? dictionaryQuizFor(categoryId) : undefined;
    const missed = results.some(result => !result.isCorrect);
    // One main step; the others follow in the same order. Nothing leads away while a result is unsaved.
    const link = (label: string, to: string, look: string, arrow = false) => blocked
      ? <button key={label} type="button" disabled className={look}>{label}</button>
      : <Link key={label} replace={to === quizReturnTo || to === '/quiz'} to={to} className={look}>{label}{arrow && <ArrowRight className="h-5 w-5 flex-none" aria-hidden="true" />}</Link>;
    const again = (look: string) => (
      <button key="again" type="button" onClick={() => void handleRestart()} disabled={isRestarting || isSavingResult || blocked} className={look}>
        <RotateCcw className="h-5 w-5 flex-none" aria-hidden="true" />{isRestarting ? 'Loading…' : isDictionaryQuiz ? 'New questions' : 'Try again'}
      </button>
    );
    const saving = keptInstead ? `Another tab saved ${keptInstead.score} out of ${keptInstead.total} first.`
      : resultSaved ? 'Your result is saved.'
      : pendingQuizResult ? `${blockedNavigationCount > 0 ? 'Navigation paused. ' : ''}${resultSaveFailed ? 'Quiz result has not saved yet.' : 'Saving your quiz result…'}` : '';
    const main = returns ? 'return' : isDictionaryQuiz ? 'again' : cards && missed ? 'cards' : 'others';
    return (
      <QuizScore
        focus title={categoryTitle || 'Quiz'} subtitle="Quiz complete" backTo={quizReturnTo} backLabel={quizReturnLabel} onBack={blocked || returns ? handleResultsBack : undefined}
        right={correctCount} total={scoredResults.length}
        detail={<>
          <p className="mt-1 text-lg">{scorePercent !== null && `${scorePercent}%${closeCount ? '. ' : ''}`}{closeCount > 0 && <span>{notScored(closeCount)}</span>}</p>
          {resultWasRefused ? (
            <div className={`mx-auto mt-2 max-w-xl rounded-2xl p-4 text-base text-ink ${resultSaved ? '' : 'bg-amber-50 dark:bg-amber-950'}`}>
              <p key={resultSaveFailed ? 'refused' : 'sending'} ref={savedLineRef} tabIndex={-1} role={resultSaveFailed ? 'alert' : 'status'} className="font-semibold focus:outline-none">{saving}</p>
              <Button data-retry="" className={`mt-2 min-w-[min(100%,14.5rem)] aria-disabled:opacity-60 ${resultSaved ? 'invisible' : ''}`} onClick={() => pendingQuizResult && void persistQuizResult(pendingQuizResult)} aria-disabled={isSavingResult}>{isSavingResult ? 'Saving…' : 'Retry saving quiz result'}</Button>
            </div>
          ) : (
            <p role="status" className="min-h-6 text-base text-muted">{saving}</p>
          )}
        </>}
        answers={results.map(result => ({ question: result.question.question, said: result.userAnswer, answer: result.question.correctAnswer, verdict: verdictOf(result) }))}
      >
        {main === 'return' ? link(quizReturnLabel, quizReturnTo, mainAction, true)
          : main === 'again' ? again(mainAction)
          : main === 'cards' ? link('Practice the cards', cards!, mainAction, true)
          : link('Other quizzes', '/quiz', mainAction, true)}
        {cards && main !== 'cards' && link('Practice the cards', cards, secondAction)}
        <div className="grid grid-cols-2 gap-3 bigtext:grid-cols-1 empty:hidden">
          {main !== 'again' && again(`${secondAction} ${main === 'others' ? 'col-span-full' : ''}`)}
          {main !== 'others' && link('Other quizzes', '/quiz', `${secondAction} ${main === 'again' ? 'col-span-full' : ''}`)}
        </div>
        {dictionaryQuiz && link('New questions from the dictionary', `/quiz/dict-${dictionaryQuiz}`, thirdAction)}
      </QuizScore>
    );
  }

  return (
    <LearnerPageShell className="flex min-h-[100svh] flex-col !pb-0">
      <LearnerPageHeader
        title={categoryTitle || 'Quiz'}
        subtitle={`${isDictionaryQuiz ? 'Dictionary quiz' : 'Guided quiz'} · Question\u00a0${currentIndex + 1}\u00a0of\u00a0${questions.length}`}
        backTo={quizReturnTo}
        backLabel={learningReturn?.label ?? (topicReturn ? `Leave quiz and return to ${curatedTopic?.title}` : 'Leave quiz')}
        onBack={handleBack}
        maxWidthClassName={WIDE}
        below={<div className="short:hidden"><LearnerProgress value={progress} label="Quiz progress" /></div>}
      />
      <main className={`mx-auto flex w-full flex-1 flex-col px-4 pt-5 short:!pt-2 md:max-lg:max-w-xl short:!max-w-none lg:grid lg:flex-none lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-x-14 lg:pb-12 lg:pt-12 ${WIDE}`}>
        <QuestionPanel
          page focusFirst id="quiz" question={currentQuestion} wording={plainQuestions(questions.map(item => item.question))[currentIndex]}
          answer={userAnswer} verdict={answerState === 'unanswered' ? null : answerState}
          onAnswer={setUserAnswer} onCheck={handleCheck}
          next={{ label: currentIndex < questions.length - 1 ? 'Next question' : 'See results', go: () => void handleNext() }}
          above={<>
            {/* The top says which question this is, so only a screen reader is told in words that it was left here. */}
            <p role="status" className={storageAvailable ? 'sr-only' : 'mb-4 text-base font-semibold text-red-700 dark:text-red-300'}>{!storageAvailable ? 'Browser storage is unavailable. Keep this quiz open to retain your progress.' : isResumed ? 'Resumed your quiz on this browser.' : ''}</p>
            <Spot name={quizSpot(categoryId ?? '')} className="mb-6 !h-28 !w-28 max-lg:!hidden" />
          </>}
          notes={<>
            <p>Ask a grown-up to read this with you if the sound does not play.</p>
            {storageAvailable && <p>If you leave, this browser keeps your place in the quiz.</p>}
            <ContentTrustNote trust={contentTrust} compact />
          </>}
          more={currentQuestion.wordId && (
            <Link
              onClick={event => { if (!confirmQuizExit()) event.preventDefault(); }}
              to={appRoutes.word(currentQuestion.wordId, { returnTo: currentAppPath(location.pathname, location.search, location.hash) })}
              className="inline-flex min-h-11 items-center gap-2 font-semibold text-coral-700 underline underline-offset-4"
            >
              <BookOpen className="h-5 w-5 flex-none" aria-hidden="true" /> Open dictionary entry
            </Link>
          )}
        />
      </main>
    </LearnerPageShell>
  );
}
