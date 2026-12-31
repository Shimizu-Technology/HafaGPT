import { describe, expect, it } from 'vitest';
import { NO_SCRAMBLE, isFull, scramble, type ScrambleGame } from './wordScramble';

// Synthetic spellings: they test the game, not the language.
const words = ['AB CD', "E'F-G?", 'HÅÑI', 'KLM', 'NOP'].map(chamorro => ({ chamorro, english: chamorro }));
const start = scramble(NO_SCRAMBLE, { words, mix: 7 });
const type = (game: ScrambleGame, letters: string) => [...letters].reduce((now, letter) => scramble(now, { letter }), game);
const answer = (game: ScrambleGame, letters: string) => scramble(type(game, letters), 'check');

describe('Word Scramble', () => {
  it('gives tiles to letters and the glottal stop only', () => {
    expect([...start.tiles].sort()).toEqual(['A', 'B', 'C', 'D']);
    expect([...scramble(start, { next: 3 }).tiles].sort()).toEqual(["'", 'E', 'F', 'G']);
  });

  it('mixes the letters, and the same way when an update runs twice', () => {
    for (let mix = 1; mix < 40; mix++) {
      const once = scramble(start, { mix });
      expect(once.tiles.join('')).not.toBe('ABCD');
      expect(scramble(start, { mix }).tiles).toEqual(once.tiles);
    }
  });

  it('adds 25 for each right word in a row, and starts over after a wrong or skipped one', () => {
    let game = answer(start, 'ABCD');
    expect([game.result, game.score]).toEqual(['right', 100]);
    game = answer(scramble(game, { next: 1 }), "E'FG");
    expect(game.score).toBe(225);
    game = answer(scramble(game, { next: 1 }), 'IHAN');
    expect([game.result, game.score, game.streak]).toEqual(['wrong', 225, 0]);
    game = scramble(scramble(game, { next: 1 }), 'skip');
    game = answer(scramble(game, { next: 1 }), 'NOP');
    expect([game.score, game.right]).toEqual([325, 3]);
    expect(scramble(game, 'check')).toBe(game); // Counted once
  });

  it('always helps with a hint, once for each word', () => {
    const shown = (game: ScrambleGame) => game.picked.map(at => game.tiles[at]).join('');
    const after = (letters: string) => shown(scramble(type(start, letters), 'hint'));
    // The next letter; the right one for a wrong one that goes back; and the two changing places.
    expect([after(''), after('AB'), after('C'), after('ACB'), after('BACD')]).toEqual(['A', 'ABC', 'A', 'ABC', 'ABCD']);
    const once = scramble(start, 'hint');
    expect(scramble(once, 'hint')).toBe(once);
    const right = type(start, 'ABCD');
    expect(scramble(right, 'hint')).toBe(right); // Nothing to help with, so it isn't used up
    expect(scramble(once, { next: 1 }).hint).toBe(false);
  });

  it('takes a plain letter for a marked one, letters back, and no check before the word is full', () => {
    const marked = scramble(scramble(start, { next: 1 }), { next: 2 });
    expect(answer(marked, 'HANI').result).toBe('right');
    const some = type(marked, 'HX');
    expect(some.picked).toHaveLength(1);
    expect(isFull(some)).toBe(false);
    expect(scramble(some, 'check')).toBe(some);
    expect(scramble(some, 'undo').picked).toEqual([]);
    expect(scramble(some, { tap: some.picked[0] }).picked).toEqual([]);
  });
});
