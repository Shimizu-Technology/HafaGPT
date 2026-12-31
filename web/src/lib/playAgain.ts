import { savedGame } from './gameRecords';

/** The games that can take their words from the dictionary too. They save which as their mode. */
const FROM_DICTIONARY = new Set(['memory_match', 'word_scramble', 'hangman', 'falling_words', 'word_catch']);

/** The game of a saved result, opened at the same topic. It waits for Play, so nothing is used up by opening it. */
export function playAgainPath({ game_type, category_id, mode }: { game_type: string; category_id: string; mode?: string | null }): string {
  const { to } = savedGame(game_type);
  // Wordle has a word of the day, and saves its level and topic as one.
  if (to === '/games' || game_type === 'chamorro_wordle' || !category_id) return to;
  const dictionary = mode === 'challenge' && FROM_DICTIONARY.has(game_type);
  return `${to}?${new URLSearchParams({ play: category_id, ...(dictionary && { words: 'dictionary' }) })}`;
}

/** The topic an address asks for. Each game checks whether it has it. */
export function askedTopic(search: string): { id: string; dictionary: boolean } | null {
  const params = new URLSearchParams(search), id = params.get('play');
  return id ? { id, dictionary: params.get('words') === 'dictionary' } : null;
}
