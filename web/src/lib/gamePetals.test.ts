import { expect, it } from 'vitest';
import { gamePetals, petalRule } from './gamePetals';

it.each([
  // Words right out of a number of words
  ['sound_match', 10, 10, 5], ['sound_match', 10, 9, 4], ['number_tap', 10, 1, 0], ['word_scramble', 5, 4, 4], ['hangman', 10, 7, 3], ['cultural_trivia', 4, 3, 3],
  // Pairs in turns
  ['memory_match', 6, 4, 5], ['memory_match', 7, 4, 4], ['memory_match', 8, 4, 4], ['picture_pairs', 10, 4, 3], ['picture_pairs', 12, 4, 2], ['picture_pairs', 30, 4, 1],
  // The word, and the tries that were left
  ['chamorro_wordle', 1, 1, 5], ['chamorro_wordle', 3, 1, 4], ['chamorro_wordle', 6, 1, 1], ['chamorro_wordle', 6, 0, 0],
  // `pairs` is a level or a row here, and doesn't count
  ['falling_words', 4, 1, 0], ['falling_words', 10, 2, 2], ['falling_words', 30, 6, 5], ['word_catch', 9, 4, 2], ['word_catch', 0, 0, 0],
])('%s with %s and %s opens %s petals', (game_type, moves, pairs, petals) => expect(gamePetals({ game_type, moves, pairs })).toBe(petals));

it('reads a round from before its numbers were saved by its stars, and shows nothing without them', () => {
  expect([0, 1, 2, 3].map(stars => gamePetals({ game_type: 'sound_match', stars }))).toEqual([0, 1, 2, 4]);
  expect(gamePetals({ game_type: 'sound_match' })).toBeNull();
  expect(petalRule({ game_type: 'sound_match', stars: 3 })).toBe('');
});

it('says what opens the petals', () => {
  expect(petalRule({ game_type: 'sound_match', moves: 10, pairs: 3 })).toBe('Every 2 right answers open a petal.');
  expect(petalRule({ game_type: 'word_scramble', moves: 5, pairs: 3 })).toBe('Every right answer opens a petal.');
  expect(petalRule({ game_type: 'cultural_trivia', moves: 4, pairs: 3 })).toBe('All right opens all five petals.');
  expect(petalRule({ game_type: 'memory_match', moves: 9, pairs: 4 })).toBe('Fewer turns open more petals: 6 or fewer open all five.');
  expect(petalRule({ game_type: 'falling_words', moves: 9 })).toBe('Every 5 words right open a petal.');
  expect(petalRule({ game_type: 'word_catch', moves: 9 })).toBe('Every 4 words caught open a petal.');
});
