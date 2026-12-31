import { describe, expect, it } from 'vitest';
import { listInWords, weekInWords } from './weekInWords';

const now = Date.parse('2027-01-08T00:00:00Z');
const kept = (total: number, ...daysAgo: number[]) => ({ total, recent: daysAgo.map(days => ({ created_at: new Date(now - days * 86_400_000).toISOString() })) });

describe('the week in words', () => {
  it('counts only the last 7 days', () => {
    expect(weekInWords(kept(5, 0, 1, 6.9, 7.1, 30), kept(1, 2), now)).toBe('Last 7 days: 3 quizzes and 1 game.');
    expect(weekInWords(kept(1, 1), kept(0), now)).toBe('Last 7 days: 1 quiz.');
  });
  it('says there may be more when all it was sent are this new', () => {
    expect(weekInWords(kept(12, 0, 1), kept(2, 0, 1), now)).toBe('Last 7 days: 2 or more quizzes and 2 games.');
    expect(weekInWords(kept(12, 0), undefined, now)).toBe('Last 7 days: 1 or more quizzes.');
  });
  it('never calls something unknown nothing', () => {
    expect(weekInWords(kept(0), kept(3, 9), now)).toBe('No quizzes or games in the last 7 days.');
    expect(weekInWords(undefined, kept(3, 9), now)).toBe('');
    expect(weekInWords(undefined, undefined, now)).toBe('');
  });
  it('joins a list', () => {
    expect(listInWords(['1 quiz', false, undefined])).toBe('1 quiz');
    expect(listInWords(['1 quiz', '2 games', '3 chats'])).toBe('1 quiz, 2 games and 3 chats');
  });
});
