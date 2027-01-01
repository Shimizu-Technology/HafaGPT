import { expect, it } from 'vitest';
import { dayWhen, listWhen } from './quizWhen';

it('leaves the year out of a list until the month could mean two of them', () => {
  const now = new Date(2027, 0, 1, 12).getTime();
  const at = (...when: [number, number, number, number, number]) => listWhen(new Date(...when).toISOString(), now).replace(/\s/g, ' ');
  expect(at(2026, 11, 31, 17, 20)).toMatch(/^Dec 31(,| at) 5:20 PM$/);
  expect(at(2026, 0, 2, 7, 5)).toMatch(/^Jan 2, 2026(,| at) 7:05 AM$/);
  // "5:20" and "PM" never part at the end of a line.
  expect(listWhen(new Date(2026, 11, 31, 17, 20).toISOString(), now)).toContain('5:20\u00a0PM');
});

it('says the day alone, with the year once it is over half a year ago', () => {
  const now = new Date(2027, 0, 1, 12).getTime();
  const on = (...when: [number, number, number]) => dayWhen(new Date(...when).toISOString(), now);
  expect([on(2027, 0, 1), on(2026, 11, 31), on(2026, 11, 28), on(2026, 0, 2)]).toEqual(['Today', 'Yesterday', 'Dec 28', 'Jan 2, 2026']);
});
