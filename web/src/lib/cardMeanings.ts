/** Two cards clash when they share a word or an English meaning: each would be a right answer for the other. */

interface WordCard {
  front: string;
  back: string;
}

/** The short meanings on a card: "Eleven; also harness, yoke" holds eleven, harness and yoke. */
function meaningKeys(back: string): string[] {
  return back
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .split(/[;,/]/)
    .map(meaning => meaning.replace(/\s+/g, ' ').trim()
      .replace(/^(?:also |(?:to|a|an|the) (?=\S))+/, '')
      .replace(/[\s.!?]+$/, ''))
    .filter(Boolean);
}

export function cardsClash(first: WordCard, second: WordCard): boolean {
  if (first.front.trim().toLowerCase() === second.front.trim().toLowerCase()) return true;
  const meanings = new Set(meaningKeys(first.back));
  return meaningKeys(second.back).some(meaning => meanings.has(meaning));
}

/** The cards, in order, without any that clashes with one already kept. */
export function withoutClashes<T extends WordCard>(cards: readonly T[]): T[] {
  const kept: T[] = [];
  for (const card of cards) {
    if (!kept.some(other => cardsClash(other, card))) kept.push(card);
  }
  return kept;
}

function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Up to `count` different meanings that would be wrong for this card. */
export function wrongMeanings(card: WordCard, pool: readonly WordCard[], count: number): string[] {
  return withoutClashes([card, ...shuffled(pool)]).slice(1, count + 1).map(other => other.back);
}
