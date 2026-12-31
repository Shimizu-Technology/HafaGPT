import { describe, expect, it } from 'vitest';
import type { PlayWord } from '../hooks/useGameWords';
import { NO_CATCH, catchStars, catchWords, dealPair, isOver, speedAt, waitAt, type CatchGame, type CatchPair } from './wordCatch';

// Synthetic words: this is about the rules, not the language.
const words: PlayWord[] = ['apple', 'river', 'window', 'cousin', 'thunder'].map((english, at) => ({ chamorro: `W${at}`, english }));
const pair = (id: number, matches: boolean): CatchPair => ({ id, word: words[id % 5], shown: matches ? words[id % 5].english : 'something else', matches, from: [0, 0], to: [1, 1], speed: 0.003 });
const withPairs = (...pairs: CatchPair[]) => pairs.reduce<CatchGame>((game, add) => catchWords(game, { add }), NO_CATCH);

describe('Word Catch', () => {
  it('shows a pair as matching only when the meaning is the word’s own', () => {
    let matching = 0;
    for (let time = 0; time < 400; time++) {
      const dealt = dealPair(words, time, 0, words[0])!;
      expect(dealt.word).not.toBe(words[0]);
      expect(dealt.shown === dealt.word.english).toBe(dealt.matches);
      matching += Number(dealt.matches);
    }
    expect(matching).toBeGreaterThan(200);
    expect(matching).toBeLessThan(320);
  });

  it('gives ten more points for each match in a row, and a heart for a wrong tap', () => {
    let game = withPairs(pair(0, true), pair(1, true), pair(2, false), pair(3, true));
    game = catchWords(catchWords(game, { take: 0, stays: false }), { take: 1, stays: false });
    expect(game).toMatchObject({ caught: 2, score: 210, streak: 2, best: 2 });
    game = catchWords(game, { take: 2, stays: false });
    expect(game).toMatchObject({ caught: 2, score: 210, streak: 0, wrong: 1, missed: [words[2]] });
    expect(catchWords(game, { take: 3, stays: false })).toMatchObject({ caught: 3, score: 310, best: 2, pairs: [] });
  });

  it('counts a pair once', () => {
    const gone = catchWords(withPairs(pair(0, true)), { take: 0, stays: false });
    expect(catchWords(gone, { take: 0, stays: false })).toBe(gone);
    const standing = catchWords(withPairs(pair(0, true)), { take: 0, stays: true });
    expect(catchWords(standing, { take: 0, stays: true })).toBe(standing);
    expect(catchWords(standing, { refuse: 0 })).toBe(standing);
  });

  it('lets pairs go without costing a heart, and keeps the matching ones to hear again', () => {
    const game = catchWords({ ...withPairs(pair(0, true), pair(1, false), pair(2, true)), streak: 4 }, { gone: [0, 1] });
    expect(game).toMatchObject({ wrong: 0, passed: 1, streak: 0, missed: [words[0]] });
    expect(game.pairs.map(one => one.id)).toEqual([2]);
    expect(catchWords({ ...withPairs(pair(1, false)), streak: 4 }, { gone: [1] })).toMatchObject({ streak: 4, passed: 0, missed: [] });
  });

  it('says no to a pair: right when it doesn’t match, and never at the cost of a heart', () => {
    expect(catchWords(withPairs(pair(0, false)), { refuse: 0 })).toMatchObject({ answered: { right: true }, refused: 1, score: 0, wrong: 0, missed: [] });
    expect(catchWords(withPairs(pair(0, true)), { refuse: 0 })).toMatchObject({ answered: { right: false }, passed: 1, wrong: 0, missed: [words[0]] });
  });

  it('is over with the third heart, and then nothing counts any more', () => {
    let game = withPairs(pair(0, false), pair(1, false), pair(2, false), pair(3, true));
    for (const take of [0, 1, 2]) { expect(isOver(game)).toBe(false); game = catchWords(game, { take, stays: false }); }
    expect(isOver(game)).toBe(true);
    expect(catchWords(game, { take: 3, stays: false })).toBe(game);
  });

  it('keeps the speeds, waits and stars it always had', () => {
    expect([0, 20, 60, 90].map(speedAt)).toEqual([0.003, 0.004, 0.006, 0.006]);
    expect([0, 10, 60, 200].map(waitAt)).toEqual([3000, 2850, 2100, 1500]);
    expect([0, 9, 10, 19, 20].map(catchStars)).toEqual([1, 1, 2, 2, 3]);
  });
});
