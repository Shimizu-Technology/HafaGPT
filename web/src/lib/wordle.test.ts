import { afterEach, describe, expect, it, vi } from 'vitest';
import { WORDLE_WORDS } from '../data/wordleWords';
import { check, keptRound, letterMarks, shareText, today, wordleScore, wordleStars, type WordleRound } from './wordle';

afterEach(() => vi.useRealTimers());
const marks = (guess: string, target: string) => check(guess, target).map(cell => cell.state[0]).join('');
const round: WordleRound = { targetWord: { word: 'HÅNOM', meaning: 'water' }, guesses: [check('NIYOK', 'HÅNOM')], currentGuess: 'H', gameMode: 'practice', difficulty: 'medium', wordMode: 'beginner', category: 'greetings', dailyKey: '' };
const kept = (change: object) => keptRound(JSON.stringify({ ...round, ...change }));

describe('Wordle', () => {
  it('marks a letter no more often than the word has it, right spots first', () => {
    expect([marks('HÅNOM', 'HÅNOM'), marks('MOMMM', 'HÅNOM'), marks('NNNNN', 'HÅNOM'), marks('OHZZZ', 'HÅNOM')]).toEqual(['ccccc', 'apaac', 'aacaa', 'ppaaa']);
  });

  it('keeps the best mark of each letter for the keyboard', () => {
    expect(letterMarks([check('MOMMM', 'HÅNOM'), check('ZZZOZ', 'HÅNOM')])).toEqual({ M: 'correct', O: 'correct', Z: 'absent' });
  });

  it('has each word once, in the list of its length', () => {
    const words = Object.entries(WORDLE_WORDS).flatMap(([letters, list]) => list.map(({ word }) => [word, word.length === Number(letters)] as const));
    expect(words.filter(([, fits]) => !fits)).toEqual([]);
    expect(new Set(words.map(([word]) => word)).size).toBe(words.length);
  });

  it('has one word a day, by the day in Guam', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-05T13:59:00Z'));
    const first = today();
    expect(first.dailyKey).toBe('wordle-daily-2026-10-05');
    vi.setSystemTime(new Date('2026-10-05T14:01:00Z'));
    expect(today().dailyKey).toBe('wordle-daily-2026-10-06');
    expect(today().word).not.toEqual(first.word);
  });

  it('goes on with a kept round, but not with a broken or an old one', () => {
    expect(kept({})).toEqual(round);
    expect(kept({ difficulty: 'odd', category: '<b>', clientAttemptId: 'x' })).toMatchObject({ difficulty: 'medium', category: 'greetings', clientAttemptId: undefined });
    expect([keptRound(null), keptRound('{'), keptRound('null'), kept({ targetWord: { word: 'ÅBC', meaning: '' } }), kept({ guesses: [[{ letter: 'NI', state: 'correct' }]] }),
      kept({ guesses: Array(6).fill(round.guesses[0]) }), kept({ currentGuess: 'TOOLONG' }), kept({ gameMode: 'daily', dailyKey: 'wordle-daily-2020-01-01' })]).toEqual(Array(8).fill(null));
  });

  it('scores as before, and shares the squares without the word', () => {
    expect([wordleScore(true, 1), wordleScore(true, 6), wordleScore(false, 6)]).toEqual([600, 100, 0]);
    expect([1, 3, 4, 5, 6].map(tries => wordleStars(true, tries))).toEqual([3, 3, 2, 2, 1]);
    expect(wordleStars(false, 6)).toBe(0);
    expect(shareText({ ...round, gameMode: 'daily' })).toBe('HåfaGPT Wordle (Daily)\n1/6\n\n🟨⬜⬜🟩⬜');
  });
});
