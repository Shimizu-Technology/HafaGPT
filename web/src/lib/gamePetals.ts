import { petalsFor } from './deckRatings';

/** What a saved round says about itself. `moves` and `pairs` mean something else in each game: see `roundInWords`. */
export interface Round { game_type: string; moves?: number | null; pairs?: number | null; stars?: number | null }

/** Words right, or caught, for each petal in the two games that go on until the hearts or the time are gone. */
const WORDS_A_PETAL: Record<string, number> = { falling_words: 5, word_catch: 4 };
const PAIRS = new Set(['memory_match', 'picture_pairs']);
/** Turns for each pair, for five petals, four, three and two. */
const TURNS = [1.5, 2, 2.5, 3];
const WORDLE_TRIES = 6;

const byTurns = (pairs: number, turns: number) => {
  const step = TURNS.findIndex(each => turns <= Math.floor(pairs * each));
  return step < 0 ? 1 : 5 - step;
};
/** A round saved before its numbers were, by its stars: never more than it earned. */
const byStars = (stars?: number | null) => (stars == null ? null : [0, 1, 2, 4][stars] ?? 0);

/** How many of the five petals a round opened. The same right after it and later in the history. */
export function gamePetals({ game_type, moves, pairs, stars }: Round): number | null {
  if (WORDS_A_PETAL[game_type]) return moves == null ? byStars(stars) : Math.min(5, Math.floor(moves / WORDS_A_PETAL[game_type]));
  if (pairs == null || !moves) return byStars(stars);
  if (PAIRS.has(game_type)) return byTurns(pairs, moves);
  if (game_type === 'chamorro_wordle') return pairs ? Math.min(5, WORDLE_TRIES + 1 - moves) : 0;
  return petalsFor(pairs, moves);
}

/** What opens the petals, in a few words. Empty for a round that was saved without its numbers. */
export function petalRule({ game_type, moves, pairs }: Round): string {
  if (WORDS_A_PETAL[game_type]) return `Every ${WORDS_A_PETAL[game_type]} words ${game_type === 'word_catch' ? 'caught' : 'right'} open a petal.`;
  if (pairs == null || !moves) return '';
  if (PAIRS.has(game_type)) return `Fewer turns open more petals: ${Math.floor(pairs * TURNS[0])} or fewer open all five.`;
  if (game_type === 'chamorro_wordle') return 'The word opens one petal, and so does each try you have left.';
  return moves % 5 ? 'All right opens all five petals.' : `Every ${moves === 5 ? 'right answer opens' : `${moves / 5} right answers open`} a petal.`;
}
