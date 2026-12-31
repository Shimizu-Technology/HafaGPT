import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { Check } from 'lucide-react';
import { describeRatings, petalsFor, type Rated } from '../../lib/deckRatings';
import { Bloom } from '../day/DayScenes';
import '../day/day.css';
import { LearnerPageHeader, LearnerPageShell, WIDE } from '../LearnerPage';
import { LearnerProgress } from '../LearnerProgress';
import { Spot } from '../SpotArt';

export const mainAction = 'action-button action-primary min-h-[3.25rem] w-full px-6 text-[1.0625rem]';
export const secondAction = 'action-button action-secondary min-h-12 w-full';
export const thirdAction = 'action-button min-h-12 w-full text-coral-700';

const picture = 'mx-auto !h-36 !w-36 bigtext:!h-24 bigtext:!w-24 short:!h-20 short:!w-20';

/** Cards rated Again, to go through once more. That ends when each one is known, so it is offered once. */
interface Missed { count: number; practiced: boolean; go: () => void }
export function MissedAgain({ count, practiced, go }: Missed) {
  return practiced
    ? <p className="flex min-h-12 w-full items-center justify-center gap-2 text-base font-semibold"><Check className="h-5 w-5 flex-none text-emerald-700 dark:text-emerald-300" aria-hidden="true" /> You got {count === 1 ? 'the missed card' : `the ${count} missed cards`} this time</p>
    : <button type="button" onClick={go} className={secondAction}>Go through the {count === 1 ? '' : `${count} `}missed {count === 1 ? 'card' : 'cards'} again</button>;
}

/** The end of a deck. The hibiscus opens one petal for each fifth of the deck you knew; with nothing rated there is no score to draw. */
export function DeckFinished({ title, source, total, rated, backTo, backLabel, trailing, headingRef, resending, onResend, missed, children }: {
  title: string; source?: string; total: number; rated: Rated[]; backTo: string; backLabel: string; trailing?: ReactNode;
  headingRef: RefObject<HTMLHeadingElement>;
  /** Refused ratings are on their way again. */
  resending: boolean;
  /** Send every refused rating again. */
  onResend: () => void;
  missed?: Missed;
  children: ReactNode;
}) {
  useEffect(() => { document.getElementById('root')?.scrollTo({ top: 0, behavior: 'instant' }); headingRef.current?.focus({ preventScroll: true }); }, [headingRef]);
  const { known, score, back, why, saves, failed } = describeRatings(total, rated);
  // A rating still on its way can be refused, so its button has its place from the start.
  const [mayFail] = useState(() => rated.some(card => card.state !== 'saved'));
  return (
    <LearnerPageShell>
      <LearnerPageHeader title={title} subtitle={source ? `${source} · Done` : 'Done'} backTo={backTo} backLabel={backLabel} trailing={trailing} maxWidthClassName={WIDE} below={<div className="short:hidden"><LearnerProgress value={100} label="Deck progress" /></div>} />
      <main className="mx-auto max-w-xl px-4 py-8 text-center short:!py-3 lg:py-12">
        <div aria-hidden="true">{rated.length ? <Bloom petals={petalsFor(known, total)} className={picture} /> : <Spot name="cards" className={picture} />}</div>
        <h2 ref={headingRef} tabIndex={-1} className="mt-2 text-3xl font-extrabold tracking-tight focus:outline-none bigtext:text-[min(1.875rem,10.7vw)]">Deck finished</h2>
        <p className="mt-1 min-h-7 text-lg">{score} {back}</p>
        {rated.length > 0 && <p className="min-h-6 text-base text-muted">{why}</p>}
        <p role="status" className={`min-h-12 text-base ${failed ? 'text-red-700 dark:text-red-300' : 'text-muted'}`}>{saves}</p>
        <div className="mt-4 space-y-3">
          {mayFail && (
            <div className="min-h-12">
              {(failed > 0 || resending) && <button type="button" data-resend="" aria-disabled={resending} onClick={onResend} className={secondAction}>{resending ? 'Saving…' : `Save ${failed} ${failed === 1 ? 'rating' : 'ratings'} again`}</button>}
            </div>
          )}
          {missed && <MissedAgain {...missed} />}
          {children}
        </div>
      </main>
    </LearnerPageShell>
  );
}
