import type { QualityRating } from '../hooks/useSpacedRepetition';

/** In how many days a card comes back, for each rating. The server works it out with the function that schedules the card. */
export type NextDays = Partial<Record<QualityRating, number>>;
/** How many cards of a deck were ever rated, and how many were remembered the last time. */
export interface DeckProgress { rated: number; remembered: number }
export interface QuizScore { score: number; total: number }

const isCount = (value: unknown, least = 0): value is number => Number.isInteger(value) && (value as number) >= least;
export const isFields = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const fields = (value: unknown) => (isFields(value) ? value : {});

/* Each of these reads one answer of the server, and gives nothing for one that isn't whole: then the page leaves it out, as if it never came. */

export function readNextDays(value: unknown): NextDays | undefined {
  const { 2: again, 3: hard, 4: good, 5: easy } = fields(value);
  return isCount(again, 1) && isCount(hard, 1) && isCount(good, 1) && isCount(easy, 1) ? { 2: again, 3: hard, 4: good, 5: easy } : undefined;
}

export function readDeckProgress(value: unknown): DeckProgress | undefined {
  const { rated, remembered } = fields(value);
  return isCount(rated) && isCount(remembered) && remembered <= rated ? { rated, remembered } : undefined;
}

export function readQuizScore(value: unknown): QuizScore | undefined {
  const { score, total } = fields(value);
  return isCount(score) && isCount(total, 1) && score <= total ? { score, total } : undefined;
}

/** The good ones of a list by name. */
export const readEach = <T,>(value: unknown, read: (one: unknown) => T | undefined): Record<string, T> =>
  Object.fromEntries(Object.entries(fields(value)).flatMap(([name, one]) => { const good = read(one); return good ? [[name, good]] : []; }));
