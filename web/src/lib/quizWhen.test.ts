import { expect, it } from 'vitest';
import { listWhen } from './quizWhen';

it('leaves the year out of a list until the month could mean two of them', () => {
  const now = new Date(2027, 0, 1, 12).getTime();
  const at = (...when: [number, number, number, number, number]) => listWhen(new Date(...when).toISOString(), now).replace(/\s/g, ' ');
  expect(at(2026, 11, 31, 17, 20)).toMatch(/^Dec 31(,| at) 5:20 PM$/);
  expect(at(2026, 0, 2, 7, 5)).toMatch(/^Jan 2, 2026(,| at) 7:05 AM$/);
});
