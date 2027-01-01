import { useState, useEffect, useRef, useCallback } from 'react';
import { useClerk, useUser } from '@clerk/clerk-react';
import { useParams, useNavigate, useNavigationType, Link, useLocation } from 'react-router-dom';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { useUpdateProgress, useAllProgress, useSendCardsSeen } from '../hooks/useLearningPath';
import { useUserPreferences } from '../hooks/useUserPreferences';
import { useAwardXP } from '../hooks/useXP';
import { wantsPictures } from '../data/learningPreferences';
import { getTopic, getNextTopic, getPath } from '../data/learningPath';
import { LessonIntro } from './LessonIntro';
import { LessonFlashcards } from './LessonFlashcards';
import { LessonQuiz } from './LessonQuiz';
import { useRecordLessonExposure } from '../hooks/useConceptEvidence';
import { LessonComplete } from './LessonComplete';
import type { Answered } from './study/AnswerList';
import { LearnerPageHeader, LearnerPageShell } from './LearnerPage';
import { LearnerProgress } from './LearnerProgress';
import { ContentTrustNote } from './ContentTrustNote';
import { getLessonTrust } from '../data/contentTrust';
import { getLearningGameReturn, readLearningGameContext } from '../lib/lessonPractice';
import { browserStorage } from '../lib/browserStorage';

import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { cardSet } from '../lib/tapQuestions';
import { cardsAgain, clearLessonResume, GUEST, loadLessonResume, saveLessonResume, emptyLessonResume, type LessonStep } from '../lib/lessonResume';
import { useTodaySessionProgress } from '../hooks/useTodaySession';

const STEPS: LessonStep[] = ['intro', 'flashcards', 'quiz', 'complete'];

const NOT_SAVED = 'Your result has not saved yet. Keep this page open and try again.';
/** The lesson counts already, and the points for it are still to come. */
const ALMOST_SAVED = 'Your lesson is saved, but not everything about it. Try once more to finish.';

const STEP_LABEL: Record<LessonStep, string> = { intro: 'Intro', flashcards: 'Cards', quiz: 'Quiz', complete: 'Done' };

interface PendingLessonExposure {
  topicId: string;
  conceptIds: string[];
}

const LESSON_EXPOSURE_QUEUE_PREFIX = 'hafagpt_lesson_exposure_v1_';

function getLessonExposureQueueKey(ownerId: string, topicId: string) {
  return `${LESSON_EXPOSURE_QUEUE_PREFIX}${ownerId}_${topicId}`;
}

function loadQueuedLessonExposure(
  ownerId: string,
  topicId: string,
): PendingLessonExposure | null {
  const rawValue = browserStorage.get(getLessonExposureQueueKey(ownerId, topicId));
  if (!rawValue) return null;
  try {
    const value: unknown = JSON.parse(rawValue);
    if (
      typeof value === 'object'
      && value !== null
      && 'topicId' in value
      && value.topicId === topicId
      && 'conceptIds' in value
      && Array.isArray(value.conceptIds)
      && value.conceptIds.every((conceptId) => typeof conceptId === 'string')
    ) {
      return { topicId, conceptIds: [...value.conceptIds] };
    }
  } catch {
    // Invalid optional browser state is discarded below.
  }
  browserStorage.remove(getLessonExposureQueueKey(ownerId, topicId));
  return null;
}

/** Orchestrate lesson instruction, practice, quiz, and completion stages. */
export function LessonPage() {
  const { topicId } = useParams<{ topicId: string }>();
  const { user } = useUser();
  return (
    <LessonPageSession key={`${user?.id ?? 'guest'}:${topicId}`} />
  );
}

function LessonPageSession() {
  const { topicId } = useParams<{ topicId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const clerk = useClerk();
  const { user } = useUser();
  const { preferences } = useUserPreferences();
  const updateProgress = useUpdateProgress();
  const startProgress = updateProgress.mutate;
  const sendCount = useSendCardsSeen();
  const recordLessonExposure = useRecordLessonExposure();
  const awardXP = useAwardXP();

  const pictures = wantsPictures(preferences);
  const cardCount = DEFAULT_FLASHCARD_DECKS[getTopic(topicId ?? '')?.flashcardCategory ?? '']?.cards.length ?? 0;
  const arrived = useNavigationType();
  const [resume, setResume] = useState(() => {
    const kept = loadLessonResume(user?.id ?? GUEST, topicId ?? '', cardCount);
    // Going on with a lesson that wasn't passed means its cards, not the old result. A reload or Back still shows the result.
    return arrived !== 'POP' && cardCount && kept.step === 'complete' && kept.saved && !kept.xpPending && (kept.score ?? 0) < 70
      ? cardsAgain(kept, pictures ? cardSet(cardCount, kept.cardIndex) : { from: 0, to: cardCount }) : kept;
  });
  const [currentStep, setCurrentStep] = useState<LessonStep>(resume.step);
  const [quizScore, setQuizScore] = useState<number | null>(resume.score);
  const [completionSaved, setCompletionSaved] = useState(resume.saved);
  const [resumeStorageAvailable, setResumeStorageAvailable] = useState(true);
  const [xpPending, setXpPending] = useState(resume.xpPending ?? false);
  const [isSavingCompletion, setIsSavingCompletion] = useState(false);
  const [progressError, setProgressError] = useState<string | null>(user && resume.step === 'complete' && (!resume.saved || resume.xpPending) ? resume.saved ? ALMOST_SAVED : NOT_SAVED : null);
  const { completeStep } = useTodaySessionProgress();
  const { data: allProgress } = useAllProgress();
  /** How much of the cards or the quiz is done, from 0 to 1. */
  const [quizDone, setQuizDone] = useState(0);
  const [pendingLessonExposure, setPendingLessonExposure] = useState<PendingLessonExposure | null>(null);
  const [lessonExposureSaveFailed, setLessonExposureSaveFailed] = useState(false);
  const lessonExposureRequestRef = useRef(0);
  const lessonExposureScopeRef = useRef<string | null>(null);

  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const previousStepRef = useRef(currentStep);
  useEffect(() => {
    if (previousStepRef.current !== currentStep) stepHeadingRef.current?.focus();
    previousStepRef.current = currentStep;
  }, [currentStep]);

  const topic = topicId ? getTopic(topicId) : undefined;

  const parsedLaunchContext = readLearningGameContext(location.search);
  const launchContext = parsedLaunchContext?.topicId === topicId ? parsedLaunchContext : null;
  const lessonReturn = getLearningGameReturn(launchContext);
  const ownerId = user?.id ?? null;

  useEffect(() => {
    const scope = ownerId && topicId ? `${ownerId}:${topicId}` : null;
    lessonExposureScopeRef.current = scope;
    lessonExposureRequestRef.current += 1;
    setPendingLessonExposure(null);
    setLessonExposureSaveFailed(false);
    if (ownerId && topicId) {
      const queuedExposure = loadQueuedLessonExposure(ownerId, topicId);
      if (queuedExposure) {
        setPendingLessonExposure(queuedExposure);
        setLessonExposureSaveFailed(true);
      }
    }

    return () => {
      if (lessonExposureScopeRef.current === scope) {
        lessonExposureScopeRef.current = null;
        lessonExposureRequestRef.current += 1;
      }
    };
  }, [ownerId, topicId]);

  useEffect(() => {
    if (!topicId) return;
    // Without an account the place is kept in this tab only, and a finished lesson leaves nothing behind.
    if (!ownerId && currentStep === 'complete') { clearLessonResume(GUEST, topicId); return; }
    setResumeStorageAvailable(saveLessonResume(ownerId ?? GUEST, topicId, {
      ...resume, step: currentStep, score: quizScore, saved: completionSaved, xpPending,
    }));
  }, [topicId, ownerId, resume, currentStep, quizScore, completionSaved, xpPending]);

  const handleCardProgress = useCallback((index: number, viewed: number[]) => {
    setResume(previous => previous.cardIndex === index && JSON.stringify(previous.viewed) === JSON.stringify(viewed)
      ? previous : { ...previous, cardIndex: index, viewed });
  }, []);

  /** The most cards sent from this page. The server keeps the highest number, so it never goes down. */
  const cardsSent = useRef(0);
  const sendCardsSeen = () => {
    const seen = currentStep === 'intro' ? 0 : Math.min(resume.viewed.length, cardCount);
    if (!topicId || !ownerId || seen <= cardsSent.current) return;
    cardsSent.current = seen;
    sendCount(ownerId, topicId, seen)
      .catch(() => { cardsSent.current = 0; }); // Sent again at the next step, on leaving, or when the lesson is opened again
  };
  const latestSend = useRef(sendCardsSeen);
  useEffect(() => { latestSend.current = sendCardsSeen; });
  // The cards count however they end: on to the quiz, skipped, or left halfway.
  useEffect(() => { if (currentStep === 'quiz' || currentStep === 'complete') latestSend.current(); }, [currentStep]);
  useEffect(() => {
    const leave = () => { if (document.visibilityState === 'hidden') latestSend.current(); };
    const send = () => latestSend.current();
    document.addEventListener('visibilitychange', leave);
    window.addEventListener('pagehide', send);
    return () => { document.removeEventListener('visibilitychange', leave); window.removeEventListener('pagehide', send); send(); };
  }, []);

  // Start is a recoverable orientation event, not lesson completion.
  useEffect(() => {
    if (topicId && ownerId) startProgress({ topicId, action: 'start' });
  }, [topicId, ownerId, startProgress]);

  if (!topic) {
    return (
      <LearnerPageShell>
        <LearnerPageHeader title="Topic not found" backTo="/learning" backLabel="Back to lessons" />
        <main className="mx-auto max-w-5xl px-4 py-6"><Link to="/learning" className="action-button action-primary min-h-12">See every lesson</Link></main>
      </LearnerPageShell>
    );
  }

  const currentStepIndex = STEPS.indexOf(currentStep);
  const set = pictures && cardCount ? cardSet(cardCount, resume.cardIndex) : { from: 0, to: cardCount };
  const cardsDone = cardCount ? resume.viewed.filter(index => index >= set.from && index < set.to).length / (set.to - set.from) : 0;
  const unseen = Array.from({ length: cardCount }, (_, index) => index).filter(index => !resume.viewed.includes(index));
  // One bar for the whole lesson, and it moves with every card and question.
  const progress = { intro: 5, flashcards: 10 + 40 * cardsDone, quiz: 50 + 45 * quizDone, complete: 100 }[currentStep];
  const contentTrust = getLessonTrust(topic.flashcardCategory);

  const goToStep = (step: LessonStep) => {
    setCurrentStep(step);
  };

  const saveLessonExposure = async (payload: PendingLessonExposure) => {
    if (!ownerId) return;
    const requestScope = `${ownerId}:${payload.topicId}`;
    const requestId = ++lessonExposureRequestRef.current;
    lessonExposureScopeRef.current = requestScope;
    setPendingLessonExposure(payload);
    setLessonExposureSaveFailed(false);
    browserStorage.set(getLessonExposureQueueKey(ownerId, payload.topicId), JSON.stringify(payload));
    cardsSent.current = Math.max(cardsSent.current, payload.conceptIds.length);
    try {
      await recordLessonExposure.mutateAsync(payload);
      if (lessonExposureScopeRef.current !== requestScope || lessonExposureRequestRef.current !== requestId) return;
      await updateProgress.mutateAsync({ topicId: payload.topicId, action: 'flashcard_viewed', flashcardsCount: payload.conceptIds.length });
      if (lessonExposureScopeRef.current !== requestScope || lessonExposureRequestRef.current !== requestId) return;
      await awardXP.mutateAsync({ activity_type: 'flashcard_complete', activity_id: payload.topicId, minutes_spent: 0, deduplicate: true });
      if (lessonExposureScopeRef.current !== requestScope || lessonExposureRequestRef.current !== requestId) return;
      browserStorage.remove(getLessonExposureQueueKey(ownerId, payload.topicId));
      setPendingLessonExposure(null);
    } catch {
      cardsSent.current = 0;
      if (lessonExposureScopeRef.current === requestScope && lessonExposureRequestRef.current === requestId) setLessonExposureSaveFailed(true);
    }
  };

  const handleIntroComplete = () => goToStep('flashcards');
  const handleFlashcardsComplete = (_cardsCount: number, conceptIds: string[]) => {
    goToStep('quiz');
    if (topicId) void saveLessonExposure({ topicId, conceptIds: [...conceptIds] });
  };

  const saveCompletion = async (score: number) => {
    if (!topicId || !ownerId || isSavingCompletion || lessonExposureScopeRef.current !== `${ownerId}:${topicId}`) return;
    setIsSavingCompletion(true);
    setXpPending(true);
    setProgressError(null);
    let kept = false;
    const requestScope = `${ownerId}:${topicId}`;
    try {
      await updateProgress.mutateAsync({ topicId, action: 'quiz_completed', quizScore: score });
      if (lessonExposureScopeRef.current !== requestScope) return;
      setCompletionSaved(true);
      kept = true;
      if (score >= 70) completeStep('learn');
      await awardXP.mutateAsync({ activity_type: 'quiz_complete', activity_id: topicId, quiz_score: score, minutes_spent: 0, deduplicate: true });
      if (lessonExposureScopeRef.current !== requestScope) return;
      if (score >= 70) await awardXP.mutateAsync({ activity_type: 'topic_complete', activity_id: topicId, minutes_spent: 0, deduplicate: true });
      if (lessonExposureScopeRef.current === requestScope) setXpPending(false);
    } catch {
      if (lessonExposureScopeRef.current === requestScope) setProgressError(kept ? ALMOST_SAVED : NOT_SAVED);
    } finally { if (lessonExposureScopeRef.current === requestScope) setIsSavingCompletion(false); }
  };
  const handleQuizComplete = (score: number, answers: Answered[]) => {
    setResume(previous => ({ ...previous, answers }));
    setQuizScore(score);
    setCompletionSaved(false);
    goToStep('complete');
    void saveCompletion(score);
  };
  const restartLesson = () => {
    setResume(emptyLessonResume()); setCurrentStep('intro'); setQuizScore(null);
    setCompletionSaved(false); setXpPending(false); setProgressError(null); setQuizDone(0);
  };

  /** On to the cards this lesson hasn't shown yet, and then a quiz about those. */
  const seeTheRest = () => {
    setResume(previous => ({ ...previous, cardIndex: unseen[0], viewed: [...previous.viewed, unseen[0]] }));
    setQuizDone(0); goToStep('flashcards');
  };

  const handleNextTopic = () => {
    const nextTopic = topicId ? getNextTopic(topicId) : undefined;
    if (nextTopic) {
      navigate(`/learn/${nextTopic.id}`);
      // Reset state for new topic
      setCurrentStep('intro');

      setQuizScore(null);
    } else {
      // All topics complete
      navigate('/');
    }
  };

  return (
    <LearnerPageShell className={`!pb-0 ${currentStep === 'quiz' ? 'flex min-h-[100svh] flex-col' : ''}`}>
      {!resumeStorageAvailable && <p role="status" className="mx-auto max-w-3xl px-4 py-3 text-base">{ownerId ? 'Browser storage is unavailable. Keep this page open until your lesson saves; reload cannot restore this attempt.' : 'Browser storage is unavailable. If you reload, this lesson starts again.'}</p>}
      <LearnerPageHeader
        title={topic.title}
        subtitle={`Step ${currentStepIndex + 1} of ${STEPS.length} · ${STEP_LABEL[currentStep]}`}
        backTo={launchContext ? lessonReturn.to : '/learning'}
        backLabel={launchContext ? lessonReturn.label : 'Back to lessons'}
        maxWidthClassName="max-w-3xl"
        below={<LearnerProgress value={progress} label="Lesson progress" />}
      />

      <main className={`learner-reading mx-auto flex max-w-3xl flex-col px-4 pt-5 ${currentStep === 'intro' ? 'short:!pt-3' : 'short:!pt-1'} ${currentStep === 'quiz' ? 'w-full flex-1' : 'min-h-[calc(100svh-6.5rem)] sm:min-h-0'}`}>
        <h2 ref={stepHeadingRef} tabIndex={-1} className={currentStep === 'intro' ? 'text-3xl font-extrabold tracking-tight focus:outline-none' : 'sr-only'}>{currentStep === 'intro' ? 'You’ll learn to say' : currentStep === 'flashcards' ? 'Practice cards' : currentStep === 'quiz' ? 'Lesson quiz' : 'Lesson results'}</h2>
        {lessonExposureSaveFailed && pendingLessonExposure && (
          <div
            role="alert"
            className="mb-5 flex flex-col gap-3 rounded-2xl bg-surface-subtle p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 flex-none" aria-hidden="true" />
              <div>
                <p className="font-semibold">Card activity has not saved yet</p>
                <p className="mt-0.5 text-base">You can keep taking the quiz and retry this save here.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => saveLessonExposure(pendingLessonExposure)}
              disabled={recordLessonExposure.isPending}
              className="action-button action-secondary min-h-11"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {recordLessonExposure.isPending
                ? 'Saving card activity…'
                : 'Retry saving card activity'}
            </button>
          </div>
        )}
        {currentStep === 'intro' && (
          <LessonIntro topic={topic} short={pictures} onComplete={handleIntroComplete} />
        )}
        
        {currentStep === 'flashcards' && (
          <LessonFlashcards
            topic={topic}
            initialIndex={resume.cardIndex}
            initialViewed={resume.viewed}
            inSets={pictures}
            onProgress={handleCardProgress}
            onComplete={handleFlashcardsComplete}
            onSkip={() => goToStep('quiz')}
          />
        )}
        
        {currentStep === 'quiz' && (
          <LessonQuiz topic={topic} picturesFirst={pictures} cardIndex={resume.cardIndex} onProgress={setQuizDone} onComplete={handleQuizComplete} />
        )}
        
        {progressError && <div role="alert" className="mb-5 rounded-2xl bg-surface-subtle p-4 text-base">
          <p>{progressError}</p><button type="button" disabled={isSavingCompletion} onClick={() => quizScore !== null && void saveCompletion(quizScore)} className="action-button action-primary mt-2 min-h-11">Retry saving lesson</button>
        </div>}
        {currentStep === 'complete' && (
          <LessonComplete
            topic={topic}
            topicIndex={0}
            completedTopics={allProgress ? getPath(topic.level).filter(candidate => allProgress.topics.some(item => item.topic.id === candidate.id && item.progress.completed_at) || (candidate.id === topic.id && completionSaved && (quizScore ?? 0) >= 70)).length : undefined}
            completionSaved={Boolean(ownerId) && completionSaved}
            isSaving={isSavingCompletion}
            onRestart={restartLesson}
            pictures={pictures}
            wordsLeft={pictures ? unseen.length : 0}
            onWordsLeft={seeTheRest}
            totalTopics={getPath(topic.level).length}
            quizScore={quizScore || 0}
            answers={resume.answers}
            onNextTopic={handleNextTopic}
            onSignUp={ownerId ? undefined : () => clerk.openSignUp({ forceRedirectUrl: '/learning' })}
          />
        )}
        <ContentTrustNote trust={contentTrust} className="py-4" compact />
      </main>
    </LearnerPageShell>
  );
}
