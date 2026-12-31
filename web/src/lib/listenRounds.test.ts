import { describe, expect, it } from 'vitest';
import { dealRounds } from './listenRounds';

describe('the rounds of a listening game', () => {
  const words = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  it('asks every word before one comes back, and never the same twice in a row', () => {
    for (let time = 0; time < 200; time++) {
      const rounds = dealRounds(words, 10);
      expect(rounds).toHaveLength(10);
      expect(new Set(rounds.slice(0, 8).map(round => round.word)).size).toBe(8);
      rounds.forEach((round, at) => {
        expect(round.word).not.toBe(rounds[at - 1]?.word);
        expect(new Set(round.options).size).toBe(4);
        expect(round.options).toContain(round.word);
      });
    }
  });
});
