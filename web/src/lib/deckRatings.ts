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

const cardCount = (count: number) => `${count} ${count === 1 ? 'card' : 'cards'}`;

/** What the ratings say, counting only the ones the server has. */
export function describeRatings(total: number, rated: Rated[]) {
  const all = rated.filter(card => card.state === 'saved').length;
  const saved = rated.filter(card => card.state === 'saved' && !card.old);
  const saving = rated.filter(card => card.state === 'saving').length;
  const failed = rated.filter(card => card.state === 'failed').length;
  const known = saved.filter(card => card.quality >= 4).length;
  const soon = saved.filter(card => card.days !== undefined && card.days <= 1).length;
  const score = !saved.length ? (saving ? '' : `You looked through ${cardCount(total)}.`)
    : !known ? `You rated ${saved.length === total ? cardCount(total) : `${saved.length} of ${cardCount(total)}`}.`
      : saved.length === total ? `You knew ${known} of ${cardCount(total)}.`
        : `You rated ${saved.length} of ${cardCount(total)} and knew ${known}.`;
  const back = !soon ? '' : `${soon === saved.length && soon > 1 ? 'All ' : ''}${soon} ${soon === 1 ? 'comes' : 'come'} back in about a day.`;
  const saves = saving || failed ? [
    saving && `Saving ${saving === 1 ? 'your rating' : `${saving} ratings`}…`,
    failed && `${failed} ${failed === 1 ? 'rating was' : 'ratings were'} not saved.`,
  ].filter(Boolean).join(' ')
      : all ? (all === 1 ? 'Your rating is saved.' : 'Your ratings are saved.')
        : 'Rate a card after you turn it, and it comes back for review.';
  return { known, score, back, saves, failed };
}
