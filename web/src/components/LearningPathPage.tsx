import type { ReactNode } from 'react';
import { ArrowRight, Check, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SignUpButton, useUser } from '@clerk/clerk-react';
import { ADVANCED_PATH, ALL_TOPICS, BEGINNER_PATH, getTopic, INTERMEDIATE_PATH, type LearningTopic } from '../data/learningPath';
import { useAllProgress, type TopicProgress } from '../hooks/useLearningPath';
import { useStreak } from '../hooks/useStreak';
import { isOpenLesson, OPEN_LESSON_ID } from '../lib/openLesson';
import { appRoutes } from '../lib/routes';
import { LearnerPageHeader, LearnerPageShell, WIDE } from './LearnerPage';
import { RecordsError } from './RecordsError';
import { Spot, topicSpot } from './SpotArt';
import { accessNote, ToolLinks } from './ToolLinks';
import { useRememberPlace } from '../lib/cameFrom';

const LEVELS = [
  { id: 'beginner', title: 'Beginner', note: 'Start here.', topics: BEGINNER_PATH },
  { id: 'intermediate', title: 'Intermediate', note: 'Questions, days and simple sentences.', topics: INTERMEDIATE_PATH },
  { id: 'advanced', title: 'Advanced', note: 'Getting around, home, work and celebrations.', topics: ADVANCED_PATH },
] as const;

const heading = 'text-2xl bigtext:text-[min(1.5rem,10.7vw)] font-bold tracking-tight';

function starsFor(score: number | null | undefined): number {
  if (score === null || score === undefined) return 0;
  return score >= 90 ? 3 : score >= 70 ? 2 : 1;
}

function Stars({ progress }: { progress: TopicProgress }) {
  const count = starsFor(progress.best_quiz_score);
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3].map(star => <Star key={star} className={`h-4 w-4 ${star <= count ? 'fill-amber-400 text-amber-600' : 'text-brown-400'}`} aria-hidden="true" />)}
      <span className="sr-only">{count} of 3 stars</span>
    </span>
  );
}

function TopicRow({ topic, progress, guest }: { topic: LearningTopic; progress?: TopicProgress; guest: boolean }) {
  const done = Boolean(progress?.completed_at);
  return (
    <li className="border-b border-cream-300 dark:border-brown-700">
      <Link to={appRoutes.topic(topic.id)} className="group flex min-h-20 items-center gap-4 bigtext:gap-[12px] py-2.5">
        <span className="relative flex-none">
          <Spot name={topicSpot(topic.id)} className="!h-14 !w-14 bigtext:!h-[48px] bigtext:!w-[48px]" />
          {done && <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-teal-700 text-white bigtext:h-[22px] bigtext:w-[22px]"><Check className="h-4 w-4 bigtext:h-[14px] bigtext:w-[14px]" strokeWidth={3} aria-hidden="true" /></span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg bigtext:text-[min(1.125rem,8.2vw)] font-semibold leading-snug">{topic.title.split(/(\d+-\d+)/).map((part, at) => at % 2 ? <span key={at} className="whitespace-nowrap">{part}</span> : part)}</span>
          <span className="flex flex-wrap items-center gap-x-2 text-base leading-snug text-muted">
            {guest ? `${topic.estimatedMinutes} min · ${accessNote(isOpenLesson(topic.id))}`
              : done && progress ? <><span>Done</span><Stars progress={progress} />{progress.best_quiz_score != null && <span>{progress.best_quiz_score}%</span>}</>
              : progress?.started_at ? <span className="font-semibold text-coral-700">Started</span>
              : `${topic.estimatedMinutes} min`}
          </span>
        </span>
        <ArrowRight className="h-5 w-5 flex-none text-coral-700 transition-transform bigtext:hidden group-hover:translate-x-1" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** Every lesson in one open list. A visitor sees which one needs no account; a member sees where they are. */
export function LearningPathPage() {
  const { user } = useUser();
  const guest = !user;
  useRememberPlace('/learning');
  const { data: progress, isError, isFetching, refetch } = useAllProgress();
  const { streak } = useStreak();
  const byTopic = new Map(progress?.topics.map(item => [item.topic.id, item.progress]) ?? []);
  const next = guest ? getTopic(OPEN_LESSON_ID) : progress && nextTopic(byTopic);
  const started = next && !guest && byTopic.get(next.id)?.started_at && !byTopic.get(next.id)?.completed_at;

  return (
    <LearnerPageShell>
      <LearnerPageHeader
        title="Lessons"
        subtitle={guest ? `${ALL_TOPICS.length} short lessons. The first one is free, no account.` : progress ? `${progress.completed_topics} of ${progress.total_topics} done` : `${ALL_TOPICS.length} short lessons`}
        spot={next ? topicSpot(next.id) : 'pencil'}
        maxWidthClassName={WIDE}
        below={(
          <div className="flex min-h-[3.25rem] flex-wrap items-center gap-x-4 gap-y-2">
            {next && <Link to={appRoutes.lesson(next.id)} className="action-button action-primary min-h-[3.25rem] px-6 text-[1.0625rem]">{started ? 'Continue' : 'Start'} {next.title} <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>}
          </div>
        )}
      />

      <main className={`mx-auto grid gap-10 px-4 py-6 sm:py-8 lg:grid-cols-[1.8fr_minmax(15rem,1fr)] lg:gap-16 ${WIDE}`}>
        <div className="space-y-10">
          {isError && <RecordsError title="Your lesson progress is unavailable" hasData={Boolean(progress)} retrying={isFetching} onRetry={() => void refetch()} />}
          {LEVELS.map(({ id, title, note, topics }) => {
            const done = topics.filter(topic => byTopic.get(topic.id)?.completed_at).length;
            return (
              <section key={id} aria-labelledby={`level-${id}`}>
                <h2 id={`level-${id}`} className={heading}>{title}</h2>
                <p className="text-base text-muted">{!guest && progress ? `${done} of ${topics.length} done` : note}</p>
                <ol className="mt-2 grid gap-x-10 sm:grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))]">
                  {topics.map(topic => <TopicRow key={topic.id} topic={topic} progress={byTopic.get(topic.id)} guest={guest} />)}
                </ol>
              </section>
            );
          })}
          {!guest && <p className="text-base text-muted">Two stars for a quiz score of 70% or more, three for 90% or more.</p>}
        </div>

        <aside className="space-y-10">
          {!guest && progress && (
            <section aria-labelledby="stats-heading">
              <h2 id="stats-heading" className={heading}>Your progress</h2>
              <dl className="mt-3 grid grid-cols-2 gap-2 bigtext:grid-cols-1">
                {([
                  ['Stars', `${progress.topics.reduce((sum, item) => sum + (item.progress.completed_at ? starsFor(item.progress.best_quiz_score) : 0), 0)}/${progress.topics.length * 3}`],
                  ['Average score', averageScore(progress.topics.map(item => item.progress))],
                  ['Cards viewed', progress.topics.reduce((sum, item) => sum + (item.progress.flashcards_viewed || 0), 0).toLocaleString()],
                  ['Day streak', streak ? streak.current_streak.toLocaleString() : <><span aria-hidden="true">—</span><span className="sr-only">Not available</span></>],
                ] as [string, ReactNode][]).map(([label, value]) => (
                  <div key={label} className="flex flex-col-reverse justify-end rounded-2xl bg-surface-subtle px-4 py-3 bigtext:!flex-row bigtext:flex-wrap bigtext:items-baseline bigtext:!justify-between bigtext:gap-x-3">
                    <dt className="text-base text-muted">{label}</dt>
                    <dd className="text-2xl font-bold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          <section aria-labelledby="tools-heading">
            <h2 id="tools-heading" className={heading}>Practice another way</h2>
            <ToolLinks guest={guest} className="mt-1" />
            <Link to="/library" className="mt-2 inline-flex min-h-11 items-center text-base font-semibold text-coral-700 underline underline-offset-4">All the tools</Link>
          </section>
          {guest && (
            <section aria-labelledby="account-heading" className="rounded-3xl bg-surface-subtle p-5 sm:p-6">
              <h2 id="account-heading" className={heading}>Keep your place</h2>
              <p className="mt-1 text-base text-muted">A free account opens every lesson and remembers where you were.</p>
              <SignUpButton mode="modal" forceRedirectUrl="/learning" signInForceRedirectUrl="/learning">
                <button type="button" className="action-button action-secondary mt-4 min-h-12">Create a free account</button>
              </SignUpButton>
            </section>
          )}
        </aside>
      </main>
    </LearnerPageShell>
  );
}

/** The lesson they were last in, or the first one not done yet. */
function nextTopic(byTopic: Map<string, TopicProgress>): LearningTopic | undefined {
  const open = ALL_TOPICS.filter(topic => !byTopic.get(topic.id)?.completed_at);
  const lastSeen = (topic: LearningTopic) => byTopic.get(topic.id)?.started_at ? byTopic.get(topic.id)?.last_activity_at ?? '0' : '';
  return open.reduce<LearningTopic | undefined>((best, topic) => !best || lastSeen(topic) > lastSeen(best) ? topic : best, undefined);
}

function averageScore(all: TopicProgress[]): string {
  const scores = all.filter(item => item.completed_at && item.best_quiz_score !== null).map(item => item.best_quiz_score as number);
  return scores.length ? `${Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)}%` : '—';
}
