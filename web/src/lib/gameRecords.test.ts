import { expect, it } from 'vitest';
import { games } from '../data/gameCatalog';
import { savedGame } from './gameRecords';

it('knows every game by the name its results are saved under', () => {
  const saved = ['chamorro_wordle', 'color_touch', 'cultural_trivia', 'falling_words', 'hangman', 'memory_match', 'number_tap', 'picture_pairs', 'simon_says', 'sound_match', 'word_catch', 'word_scramble'];
  expect(saved.map(type => savedGame(type).to).sort()).toEqual(games.map(game => game.to).sort());
  expect(savedGame('hangman').title).toBe('Word Guess');
  expect(savedGame('an_old_game').title).toBe('An Old Game');
});
