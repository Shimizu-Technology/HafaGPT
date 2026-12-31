import { describe, expect, it } from 'vitest';
import type { PlayWord } from '../hooks/useGameWords';
import { HEARTS, NO_FALL, dealWord, fall, fallStars, isOver, levelOf, speedOf, type FallGame } from './fallingWords';

// Synthetic words: this is about the rules, not the language.
const words: PlayWord[] = ['apple', 'river', 'window', 'cousin', 'thunder'].map((english, at) => ({ chamorro: `W${at}`, english }));
const begin = () => fall(NO_FALL, { start: dealWord(words, NO_FALL) });
const answer = (game: FallGame, right = true) => fall(game, { pick: right ? game.round!.word.english : game.round!.options.find(one => one !== game.round!.word.english)! });
const next = (game: FallGame) => fall(game, { next: dealWord(words, game) });

describe('Falling Words', () => {
  it('offers the meaning once, among three others', () => {
    for (let time = 0; time < 40; time++) {
      const { word, options } = dealWord(words, NO_FALL);
      expect(new Set(options).size).toBe(4);
      expect(options.filter(one => one === word.english)).toHaveLength(1);
    }
  });

  it('shows every word before one comes back, and never the same one twice in a row', () => {
    let game = begin();
    const seen = [game.round!.word.chamorro];
    for (let at = 1; at < 40; at++) { game = next(answer(game)); seen.push(game.round!.word.chamorro); }
    expect(new Set(seen.slice(0, 5)).size).toBe(5);
    seen.slice(1).forEach((word, at) => expect(word).not.toBe(seen[at]));
  });

  it('gives more points for words in a row, and starts that again after a miss', () => {
    let game = answer(begin());
    game = answer(next(game));
    expect(game).toMatchObject({ right: 2, score: 225, streak: 2 });
    game = answer(next(game), false);
    expect(game).toMatchObject({ right: 2, score: 225, streak: 0, result: 'wrong' });
    expect(game.missed).toEqual([game.round!.word]);
    expect(answer(next(game))).toMatchObject({ right: 3, score: 325 });
  });

  it('counts a word once, also when a tap and the ground come together', () => {
    const game = answer(begin());
    expect(fall(game, 'land')).toBe(game);
    const landed = fall(begin(), 'land');
    expect(landed).toMatchObject({ result: 'landed', picked: null });
    expect(answer(landed)).toBe(landed);
  });

  it('ends after three misses or thirty words', () => {
    let game = begin();
    for (let miss = 1; miss <= HEARTS; miss++) { game = fall(game, 'land'); expect(isOver(game)).toBe(miss === HEARTS); if (miss < HEARTS) game = next(game); }
    game = begin();
    for (let at = 1; at <= 30; at++) { game = answer(game); expect(isOver(game)).toBe(at === 30); if (at < 30) game = next(game); }
  });

  it('keeps the levels, speeds and stars it always had', () => {
    expect([0, 4, 5, 9, 10, 25, 29, 30].map(levelOf)).toEqual([1, 1, 2, 2, 3, 6, 6, 6]);
    // A word took 85 / 0.15 sixtieths of a second to come down: about nine and a half seconds.
    expect(100 / speedOf(1) / 60).toBeCloseTo(85 / 0.15 / 60, 6);
    expect(100 / speedOf(6) / 60).toBeCloseTo(85 / 0.3 / 60, 6);
    expect([0, 4, 5, 9, 10, 30].map(fallStars)).toEqual([1, 1, 2, 2, 3, 3]);
  });
});
