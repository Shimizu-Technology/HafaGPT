import type { QualityRating } from '../hooks/useSpacedRepetition';

/** How many of the hibiscus's five petals a score opens. Rounded down, so it never shows more than was earned. */
export const petalsFor = (right: number, total: number): number => (total > 0 ? Math.floor((5 * right) / total) : 0);

export interface Rated {
  quality: QualityRating;
  state: 'saving' | 'saved' | 'failed';
  /** Days until the server brings the card back, counted from the rating to the hour. */
  days?: number;
  /** From before the deck started again or changed: it still has to be saved, but isn't part of this score. */
  old?: boolean;
}

/** A wait in words, short enough for a button on a phone. A long one is rounded, and `said` tells so. */
export function waitText(days: number): { shown: string; said: string } {
  if (days < 100) return { shown: `${days} ${days === 1 ? 'day' : 'days'}`, said: `${days} ${days === 1 ? 'day' : 'days'}` };
  if (days < 365) return { shown: `${Math.round(days / 30.4)} mo.`, said: `about ${Math.round(days / 30.4)} months` };
  const years = Math.round(days / 365);
  return { shown: `${years} yr.`, said: `about ${years} ${years === 1 ? 'year' : 'years'}` };
}

/** "3 come back in 1 day, 9 in 6 days and 2 in 15 days." Only what the server said. */
function describeWaits(saved: Rated[]): string {
  const groups = new Map<number, number>();
  for (const { days } of saved) if (days !== undefined) groups.set(days, (groups.get(days) ?? 0) + 1);
  const waits = [...groups].sort(([a], [b]) => a - b);
  if (!waits.length) return '';
  const come = (count: number) => (count === 1 ? 'comes' : 'come');
  if (waits.length === 1) {
    const [[days, count]] = waits;
    return `${count === saved.length && count > 1 ? 'All ' : ''}${count} ${come(count)} back in ${waitText(days).said}.`;
  }
  const near = waits.slice(0, waits.length > 3 ? 2 : 3).map(([days, count], at) => `${count} ${at ? '' : `${come(count)} back `}in ${waitText(days).said}`);
  const later = waits.length > 3 ? waits.slice(2).reduce((sum, [, count]) => sum + count, 0) : 0;
  if (later) near.push(`${later} later`);
  return `${near.slice(0, -1).join(', ')} and ${near[near.length - 1]}.`;
}

const cardCount = (count: number) => `${count} ${count === 1 ? 'card' : 'cards'}`;

/** What the ratings say, counting only the ones the server has. */
export function describeRatings(total: number, rated: Rated[]) {
  const all = rated.filter(card => card.state === 'saved').length;
  const saved = rated.filter(card => card.state === 'saved' && !card.old);
  const saving = rated.filter(card => card.state === 'saving').length;
  const failed = rated.filter(card => card.state === 'failed').length;
  // As the server counts it: Hard is remembered too, with help.
  const known = saved.filter(card => card.quality >= 3).length;
  const score = !saved.length ? (saving ? '' : `You looked through ${cardCount(total)}.`)
    : !known ? `You rated ${saved.length === total ? cardCount(total) : `${saved.length} of ${cardCount(total)}`}.`
      : saved.length === total ? `You remembered ${known} of ${cardCount(total)}.`
        : `You rated ${saved.length} of ${cardCount(total)} and remembered ${known}.`;
  const back = describeWaits(saved);
  const saves = saving || failed ? [
    saving && `Saving ${saving === 1 ? 'your rating' : `${saving} ratings`}…`,
    failed && `${failed} ${failed === 1 ? 'rating was' : 'ratings were'} not saved.`,
  ].filter(Boolean).join(' ')
      : all ? (all === 1 ? 'Your rating is saved.' : 'Your ratings are saved.')
        : 'Rate a card after you turn it, and it comes back for review.';
  return { known, score, back, why: back && 'Each time you remember a card, it waits longer.', saves, failed };
}
