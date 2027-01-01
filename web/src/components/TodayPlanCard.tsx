import { ArrowRight, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DUE_REVIEW, dueTitle, SOUND_MATCH, type TodayActivity, type TodayActivityKind, type TodayPlan } from '../lib/todayPlan';
import { activityStep } from '../lib/todaySession';
import { Spot, topicSpot, type SpotName } from './SpotArt';
import { useTodaySessionProgress } from '../hooks/useTodaySession';

const SPOTS = { review: 'cards', lesson: 'stories', listen: 'speech', practice: 'speech', play: 'games' } satisfies Record<TodayActivityKind, SpotName>;
interface TodayPlanCardProps { plan: TodayPlan | null; isLoading?: boolean; /** One of today's games is left. */ gamesLeft?: boolean; /** A recording loads here. */ sound?: boolean; /** Cards due now. The plan keeps the count of when it was made. */ due?: number }

export function TodayPlanCard({ plan, isLoading = false, gamesLeft = true, sound = true, due }: TodayPlanCardProps) {
  const { session, contextualHref, storageAvailable } = useTodaySessionProgress(plan);
  const kept = session?.plan ?? plan;
  const completed = session?.completed ?? [];
  const current = kept && { ...kept, activities: kept.activities.map(step => step.id === DUE_REVIEW ? { ...step, title: dueTitle(completed.includes(step.id) ? undefined : due) } : step) };
  if (!current && isLoading) return (
    <section aria-label="Loading today's session" className="min-h-60 rounded-3xl bg-surface p-5 text-ink sm:p-6">
      <p className="text-base text-muted">Preparing your session…</p>
    </section>
  );
  if (!current) return null;
  const open = current.activities.filter(activity => !completed.includes(activity.id));
  // The button never leads to a game they can't start or hear. Its step stays in the list.
  // Nor to a review with no cards in it.
  const canDo = ({ id, kind, to }: TodayActivity) => id === DUE_REVIEW ? due !== 0 : kind !== 'play' || (gamesLeft && (sound || !to.startsWith(SOUND_MATCH)));
  const next = open.find(canDo);
  // The day's plan is kept from this morning. The lesson may have been opened since.
  const begun = completed.length > 0 || Boolean(next && (plan?.activities.find(({ id }) => id === next.id) ?? next).begun);
  const finished = !next && current.activities.length > 0;
  const nextTopicId = next ? /^(?:lesson|use)-(.+)$/.exec(next.id)?.[1] : undefined;
  const spot = !next ? 'celebration' : nextTopicId && next.kind === 'lesson' ? topicSpot(nextTopicId) : SPOTS[next.kind];
  return (
    <section aria-labelledby="today-session-title" className="rounded-3xl bg-surface p-5 text-ink sm:p-6 lg:grid lg:grid-cols-[1.1fr_1fr] lg:gap-10">
      <div className="flex flex-col">
        <h2 id="today-session-title" className="text-base font-semibold text-muted">{finished ? open.length ? 'Your session for today' : 'Your session is complete' : begun ? 'Pick up where you left off' : 'Your session for today'}</h2>
        {/* With large text the task and its button come first, and the drawing after them. */}
        <div className="mt-2 flex flex-wrap items-center gap-4 bigtext:contents">
          <Spot name={spot} className="!h-16 !w-16 bigtext:order-last bigtext:mt-4 sm:!h-20 sm:!w-20" />
          <div className="min-w-[min(100%,10rem)] flex-1 bigtext:mt-2 bigtext:flex-none">
            <p className="text-balance text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{next ? next.title : 'All done for today'}</p>
            <p className="mt-1 text-base leading-snug text-muted">{next ? next.description : !open.length ? 'You finished your planned steps. Review again when cards are due.'
              : open.every(({ id }) => id === DUE_REVIEW) ? 'No cards are due right now. They come back when it’s time to see them again.'
              : !gamesLeft ? 'The game can wait: today’s free games are used up.' : 'The game can wait: its sound isn’t loading right now.'}</p>
          </div>
        </div>
        <div className="mt-5 lg:mt-auto lg:pt-5"><Link to={next ? contextualHref(next.to, activityStep(next)) : '/learning'} className="action-button action-primary min-h-[3.25rem] w-full text-[1.0625rem]">
          {finished ? 'Choose another topic' : begun ? 'Continue today' : 'Start today'}<ArrowRight className="h-5 w-5" aria-hidden="true" />
        </Link></div>
      </div>
      <div className="mt-5 lg:mt-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-base">
          <p className="font-semibold" aria-live="polite">{completed.length} of {current.activities.length} steps complete</p>
          <p className="text-muted">About {current.totalMinutes} min · at your pace</p>
        </div>
        <ol className="mt-2" aria-label="Today's learning steps">
          {current.activities.map((activity, index) => {
            const done = completed.includes(activity.id);
            const isNext = activity === next;
            return <li key={activity.id} className="border-t border-cream-300 dark:border-brown-700">
              <Link to={contextualHref(activity.to, activityStep(activity))} aria-current={isNext ? 'step' : undefined} className="flex min-h-14 items-center gap-3 py-2">
                <span aria-hidden="true" className={`flex h-8 w-8 flex-none items-center justify-center rounded-full text-base font-bold ${done ? 'bg-teal-700 text-white' : isNext ? 'bg-action text-on-action' : 'border-2 border-brown-300 text-muted dark:border-brown-500'}`}>{done ? <Check className="h-5 w-5" /> : index + 1}</span>
                <span className="min-w-0 flex-1 text-base font-semibold leading-snug">{activity.title}{done ? ' — complete' : ''}</span>
              </Link>
            </li>;
          })}
        </ol>
        {!storageAvailable && <p role="status" className="mt-3 text-base text-amber-800 dark:text-amber-200">Browser storage is unavailable. Keep this page open to retain your session.</p>}
      </div>
    </section>
  );
}
