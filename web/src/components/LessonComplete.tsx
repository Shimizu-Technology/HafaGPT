import { Link, useLocation } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Bloom } from './day/DayScenes';
import './day/day.css';
import { petalsFor } from '../lib/deckRatings';
import { AnswerList, type Answered } from './study/AnswerList';
import { LearningTopic, getNextTopic } from '../data/learningPath';
import { getLessonPractice, readLearningGameContext } from '../lib/lessonPractice';
import { withTodayStep } from '../lib/todaySession';

interface LessonCompleteProps {
  topic: LearningTopic;
  topicIndex: number;
  totalTopics: number;
  completedTopics?: number;
  quizScore: number;
  answers?: Answered[];
  completionSaved?: boolean;
  isSaving?: boolean;
  /** Experience points for this quiz, once the server has given them. */
  earned?: { xp: number; level?: number } | null;
  /** Without an account the result is not saved, so say so and offer one. */
  onSignUp?: () => void;
  onRestart?: () => void;
  /** How many of the lesson's words had no card yet, when its cards come in sets. */
  wordsLeft?: number;
  onWordsLeft?: () => void;
  onNextTopic: () => void;
}

export function LessonComplete({ topic, totalTopics, completedTopics, quizScore, answers = [], completionSaved = false, isSaving = false, earned, onSignUp, onRestart, wordsLeft = 0, onWordsLeft, onNextTopic }: LessonCompleteProps) {
  const location = useLocation();
  const isPassing = quizScore >= 70;
  const nextTopic = getNextTopic(topic.id);
  const candidateContext = readLearningGameContext(location.search);
  const context = candidateContext?.topicId === topic.id ? candidateContext : null;
  const practice = getLessonPractice(topic, context ? { source: context.source, returnTo: context.returnTo } : undefined);
  const lessonReturn = {
    to: context?.returnTo ?? '/learning',
    label: context?.source === 'topic' ? `Back to ${context.topicTitle}`
      : context?.source === 'today' ? 'Back to My day' : 'Back to lessons',
  };
  const today = context?.source === 'today';
  const practiceHref = practice ? today ? withTodayStep(practice.href, 'use') : practice.href : '/games';
  const levelLabel = `${topic.level[0].toUpperCase()}${topic.level.slice(1)}`;
  const main = 'action-button action-primary min-h-[3.25rem] w-full text-[1.0625rem]';
  const second = 'action-button action-secondary min-h-12 w-full';
  const rest = isPassing && wordsLeft > 0 && <button type="button" onClick={onWordsLeft} disabled={isSaving} className={second}>{wordsLeft === 1 ? 'See the other word' : `See the other ${wordsLeft} words`}</button>;
  return (
    <div className="mx-auto w-full max-w-xl">
    <div className="space-y-3 text-center">
      <Bloom petals={petalsFor(quizScore, 100)} className="mx-auto h-32 w-32" />
      <h2 className="text-3xl bigtext:text-[min(1.875rem,10.7vw)] font-extrabold tracking-tight">{isPassing ? completionSaved ? 'Lesson complete' : 'Quiz finished' : 'Keep practicing'}</h2>
      <p className="text-lg">{topic.title} · {quizScore}% quiz score</p>
      <p className="min-h-12 text-base text-muted" role="status">{onSignUp ? 'Your result was not saved. A free account saves your progress and opens the other lessons.' : isSaving ? 'Saving your lesson…' : completionSaved ? isPassing ? 'Course progress saved. Recall improves with practice over time.' : 'Result saved. Score 70% to complete this topic.' : 'Course progress has not saved yet.'}</p>
      {/* In the page, with its place kept, so it never covers a button. */}
      {!onSignUp && <p role="status" className="!mt-0 min-h-7 text-lg font-bold">{earned && <>+{earned.xp} XP{earned.level !== undefined && ` · You reached level ${earned.level}`}</>}</p>}
      {completedTopics !== undefined && <p className="text-base text-muted">{levelLabel} Path Progress: {completedTopics}/{totalTopics} topics completed</p>}
      {completedTopics === totalTopics && <p className="text-base font-semibold">You've completed all {topic.level} topics!</p>}

      <div className="space-y-3 pt-3">
        {!isPassing && <button type="button" onClick={onRestart} disabled={isSaving} className={main}>Try again</button>}
        {onSignUp ? (
          <>
            <button type="button" onClick={onSignUp} className={isPassing ? main : second}>Create a free account</button>
            <Link to="/" replace className={second}>Use it in my day</Link>
            {rest}
          </>
        ) : (
          <>
            {today && <Link to="/" replace className={main}>Continue my day<ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>}
            {!today && isPassing && nextTopic && <button type="button" onClick={onNextTopic} disabled={isSaving} className={main}>Continue to {nextTopic.title}<ArrowRight className="h-5 w-5" aria-hidden="true" /></button>}
            {rest}
            {isPassing && practice && (
              <section className="rounded-3xl bg-surface-subtle p-5 text-left">
                <h3 className="text-lg font-bold">Practice what you learned</h3>
                <p className="text-base text-muted">{practice.description}</p>
                <Link to={practiceHref} className="mt-1 inline-flex min-h-11 items-center gap-2 font-semibold text-coral-700 underline underline-offset-4">Practice {topic.title}<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
              </section>
            )}
          </>
        )}
        {isPassing && onRestart && <button type="button" onClick={onRestart} disabled={isSaving} className={second}>Review this lesson again</button>}
        <Link to={lessonReturn.to} replace className="action-button min-h-12 w-full text-coral-700">{lessonReturn.label}</Link>
      </div>
    </div>
    {answers.length > 0 && <section aria-label="Your answers" className="mt-8"><AnswerList answers={answers} /></section>}
    </div>
  );
}
