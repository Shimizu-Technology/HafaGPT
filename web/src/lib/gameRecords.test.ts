import { describe, expect, it } from 'vitest';
import { games } from '../data/gameCatalog';
import { roundInWords, roundLevel, savedGame, SAVED_GAMES } from './gameRecords';

describe('saved games', () => {
  it('knows every game by the name its results are saved under', () => {
    expect(SAVED_GAMES.map(({ type }) => savedGame(type).to).sort()).toEqual(games.map(game => game.to).sort());
    expect(savedGame('hangman').title).toBe('Word Guess');
    expect(savedGame('an_old_game')).toEqual({ to: '/games', title: 'An Old Game' });
  });

  it.each([
    ['memory_match', 8, 6, '6 pairs in 8 turns'], ['picture_pairs', 5, null, 'Done in 5 turns'], ['picture_pairs', 5, 4, '4 pairs in 5 turns'], ['sound_match', 10, 8, '8 of 10 right'],
    ['chamorro_wordle', 1, 1, 'Found in 1 try'], ['chamorro_wordle', 6, 0, 'Not found this time'],
    ['word_scramble', 10, 7, '7 words right'], ['hangman', null, 1, '1 word right'],
    ['falling_words', 12, 3, '12 words right, up to level 3'], ['word_catch', 9, 4, '9 words caught, 4 in a row at best'], ['word_catch', 0, 0, '0 words caught'],
    ['cultural_trivia', null, 8, '8 answers right'], ['sound_match', null, null, ''], ['memory_match', null, null, ''],
  ])('%s with %s and %s reads as "%s"', (game_type, moves, pairs, words) => expect(roundInWords({ game_type, moves, pairs })).toBe(words));

  it('names a level only where someone chose it', () => {
    expect(roundLevel({ game_type: 'memory_match', difficulty: 'hard' })).toBe('Hard');
    expect(roundLevel({ game_type: 'hangman', difficulty: 'medium' })).toBe('');
    expect(roundLevel({ game_type: 'memory_match', difficulty: null })).toBe('');
    // Without a time limit there is no level to choose, though "medium" is saved.
    expect(roundLevel({ game_type: 'cultural_trivia', mode: 'practice', difficulty: 'medium' })).toBe('');
    expect(roundLevel({ game_type: 'cultural_trivia', mode: 'challenge', difficulty: 'hard' })).toBe('Hard');
  });
});
