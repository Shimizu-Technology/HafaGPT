import { useId } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import type { QualityRating } from '../../hooks/useSpacedRepetition';
import type { NextDays } from '../../lib/studyAnswers';
import { waitText } from '../../lib/deckRatings';
import { Bloom } from '../day/DayScenes';
import '../day/day.css';

/** The better a word is known, the more of the hibiscus is open. */
const RATINGS: { quality: QualityRating; label: string; hint: string; short: string; petals: number }[] = [
  { quality: 2, label: 'Again', hint: 'I did not remember', short: 'Forgot', petals: 1 },
  { quality: 3, label: 'Hard', hint: 'I remembered with help', short: 'Barely', petals: 2 },
  { quality: 4, label: 'Good', hint: 'I remembered', short: 'Got it', petals: 4 },
  { quality: 5, label: 'Easy', hint: 'I knew it right away', short: 'At once', petals: 5 },
];

const arrow = 'flex h-12 w-12 flex-none items-center justify-center rounded-full border border-brown-300 bg-surface-subtle text-ink aria-disabled:cursor-default aria-disabled:opacity-40 dark:border-brown-500';

function Wait({ days }: { days?: number }) {
  if (days === undefined) return <span aria-hidden="true" className="h-5 lg:hidden short:hidden" />;
  const { shown, said } = waitText(days);
  return (
    <span className="whitespace-nowrap text-base leading-5 text-muted lg:flex-none short:!text-ink">
      <span aria-hidden="true">{shown}</span><span className="sr-only">Comes back in {said}</span>
    </span>
  );
}

/** There from the start and switched on by turning the card, so nothing moves under a thumb. */
export function RatingPanel({ turned, days, saving, saved = false, error, resend, onRate, moves }: {
  turned: boolean;
  /** When this card comes back for each rating, if the server said. */
  days?: NextDays;
  /** The rating on its way to the server. */
  saving?: QualityRating | null;
  /** The last rating reached the server. */
  saved?: boolean;
  error?: string | null;
  /** Ratings of other cards that were refused, to save again from here. Shown until this card is turned. */
  resend?: { failed: number; busy: boolean; go: () => void };
  onRate: (quality: QualityRating) => void;
  /** Leave out where the cards come one after another. */
  moves?: { onPrevious?: () => void; onNext?: () => void; last: boolean };
}) {
  const questionId = useId();
  const busy = saving != null;
  const again = !turned && !busy && !error && resend && (resend.failed > 0 || resend.busy) ? resend : null;
  return (
    <div className="short:flex short:flex-wrap short:items-center short:gap-x-2">
      <div className="flex min-h-12 items-center justify-between gap-2 bigtext:flex-wrap short:!contents">
        {moves && <button type="button" aria-label="Previous card" aria-disabled={!moves.onPrevious} onClick={moves.onPrevious} className={`${arrow} short:order-1`}><ArrowLeft className="h-5 w-5" aria-hidden="true" /></button>}
        {/* A new element for a problem, so it is read out. */}
        <p key={error ? 'error' : again ? 'again' : 'question'} id={questionId} role={error || again ? 'alert' : undefined} className={`min-w-0 flex-1 text-balance text-center text-base font-semibold leading-6 bigtext:order-first bigtext:min-h-[3lh] bigtext:basis-full short:!basis-full short:pb-1 ${error ? 'text-red-700 dark:text-red-300' : ''}`}>
          {again ? (
            <button type="button" data-resend="" aria-disabled={again.busy} onClick={again.go} className="min-h-12 w-full font-semibold text-red-700 underline underline-offset-4 dark:text-red-300">{again.busy ? 'Saving…' : `${again.failed} ${again.failed === 1 ? 'rating' : 'ratings'} not saved. Save again`}</button>
          ) : error ?? (busy ? 'Saving…' : turned ? (days ? 'Did you remember? It comes back in:' : 'How well did you remember?') : saved ? 'Saved. Now turn this card' : 'Turn the card, then rate it')}
        </p>
        {moves && <button type="button" aria-label={moves.last ? 'Finish this deck' : 'Next card'} aria-disabled={!moves.onNext} onClick={moves.onNext} className={`${arrow} short:order-3`}>{moves.last ? <Check className="h-5 w-5" aria-hidden="true" /> : <ArrowRight className="h-5 w-5" aria-hidden="true" />}</button>}
      </div>
      <div role="group" aria-labelledby={questionId} className="mt-3 grid grid-cols-4 gap-2 bigtext:grid-cols-2 short:[@media(max-width:28rem)]:!grid-cols-2 lg:grid-cols-1 short:order-2 short:!mt-0 short:min-w-0 short:flex-1">
        {RATINGS.map(({ quality, label, hint, short, petals }) => (
          <div key={quality} className="relative flex min-w-0">
          {/* Before the turn a small box with its flower on top, in the place the whole button takes: the bar never moves. */}
          {!turned && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end gap-1 lg:hidden short:hidden">
              <Bloom petals={petals} className="h-7 w-7 opacity-45 dark:opacity-70" />
              <span className="flex min-h-11 w-full items-center justify-center rounded-2xl border border-cream-300 bg-surface-subtle text-base font-bold text-muted dark:border-brown-700">{label}</span>
            </span>
          )}
          <button
            type="button"
            disabled={!turned}
            // Still in reach while it saves, so a keyboard keeps its place.
            aria-disabled={busy || undefined}
            onClick={() => { if (!busy) onRate(quality); }}
            className={`group flex min-h-[4.75rem] w-full min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border px-1 py-2 text-ink disabled:border-cream-300 disabled:text-muted dark:disabled:border-brown-700 lg:min-h-16 lg:flex-row lg:justify-start lg:gap-4 lg:px-4 lg:text-left short:!grid short:!min-h-[3.125rem] short:grid-cols-[auto_auto] short:[@media(max-width:36rem)]:!grid-cols-[auto] short:!content-center short:!items-center short:!gap-x-2 short:!gap-y-0 short:!py-1 short:text-left [@media(hover:hover)]:hover:enabled:border-coral-600 [@media(hover:hover)]:hover:enabled:bg-coral-50 ${turned ? '' : 'opacity-0 lg:opacity-100 short:opacity-100'} ${saving === quality ? 'border-coral-600 bg-coral-100' : 'border-brown-300 bg-surface-subtle dark:border-brown-500'}`}
          >
            {/* Sideways with larger text the words need the flower's room. */}
            <span aria-hidden="true" className="flex-none group-disabled:opacity-45 dark:group-disabled:opacity-70 tiny:hidden short:row-span-2 short:[@media(max-width:36rem)]:!hidden"><Bloom petals={petals} className="h-7 w-7 lg:h-9 lg:w-9" /></span>
            <span className={`min-w-0 lg:flex-1 ${turned && days ? '' : 'short:row-span-2'}`}>
              <span className="block text-base font-bold leading-tight">{label}</span>{' '}
              {/* A phone has room for a word or two, and none held sideways. Their place is there before the card is turned, so nothing moves. */}
              <span aria-hidden="true" className={`block text-base leading-tight lg:hidden short:hidden ${turned ? '' : 'invisible'}`}>{short}</span>
              <span className="sr-only lg:not-sr-only lg:block lg:text-base lg:leading-snug lg:text-muted">{hint}</span>
            </span>
            {/* Its line is kept while the time is not known yet, or never comes. */}
            <Wait days={turned ? days?.[quality] : undefined} />
          </button>
          </div>
        ))}
      </div>
    </div>
  );
}
