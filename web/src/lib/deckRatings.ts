import type { QualityRating } from '../hooks/useSpacedRepetition';

/** How many of the hibiscus's five petals a score opens. Rounded down, so it never shows more than was earned. */
export const petalsFor = (right: number, total: number): number => (total > 0 ? Math.floor((5 * right) / total) : 0);

export interface Rated {
  quality: QualityRating;
  state: 'saving' | 'saved' | 'failed';
  /** Days until the server brings the card back. */
  days?: number;
}

const cardCount = (count: number) => `${count} ${count === 1 ? 'card' : 'cards'}`;

/** What the ratings say, counting only the ones the server has. */
export function describeRatings(total: number, rated: Rated[]) {
  const saved = rated.filter(card => card.state === 'saved');
  const saving = rated.filter(card => card.state === 'saving').length;
  const failed = rated.filter(card => card.state === 'failed').length;
  const known = saved.filter(card => card.quality >= 4).length;
  const tomorrow = saved.filter(card => card.days !== undefined && card.days <= 1).length;
  const score = !saved.length ? (saving ? '' : `You looked through ${cardCount(total)}.`)
    : !known ? `You rated ${saved.length === total ? cardCount(total) : `${saved.length} of ${cardCount(total)}`}.`
      : saved.length === total ? `You knew ${known} of ${cardCount(total)}.`
        : `You rated ${saved.length} of ${cardCount(total)} and knew ${known}.`;
  const back = !tomorrow ? '' : tomorrow === saved.length && tomorrow > 1 ? `All ${tomorrow} come back for review tomorrow.`
    : `${tomorrow} ${tomorrow === 1 ? 'comes' : 'come'} back for review tomorrow.`;
  const saves = saving || failed ? [
    saving && `Saving ${saving === 1 ? 'your last rating' : `${saving} ratings`}…`,
    failed && `${failed} ${failed === 1 ? 'rating was' : 'ratings were'} not saved. Go back to that card to try again.`,
  ].filter(Boolean).join(' ')
      : saved.length ? (saved.length === 1 ? 'Your rating is saved.' : 'Your ratings are saved.')
        : 'Rate a card after you turn it, and it comes back for review.';
  return { known, score, back, saves, failed: failed > 0 };
}
