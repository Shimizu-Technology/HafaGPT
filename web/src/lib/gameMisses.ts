import type { HeardWord } from '../data/listeningWords';
import { browserStorage } from './browserStorage';

/** A trivia question and what they said to it. Nothing said means that the time ran out. */
export interface MissedQuestion { question: string; said: string }

const KEPT = 60;

/** The server keeps a game's score, not what was in it. So what was missed stays in this browser, by account and result. */
function kept<T>(name: string, isOne: (one: T) => boolean) {
  const key = (owner: string) => `hafagpt_${name}_v1_${owner}`;
  const read = (owner: string): [id: string, missed: T[]][] => {
    try {
      const all: unknown = JSON.parse(browserStorage.get(key(owner)) ?? '[]');
      return Array.isArray(all) ? all.filter(one => Array.isArray(one) && typeof one[0] === 'string' && Array.isArray(one[1]) && one[1].every(isOne)) : [];
    } catch { return []; }
  };
  return {
    keep(owner: string, id: string, missed: T[]) {
      if (missed.length) browserStorage.set(key(owner), JSON.stringify([[id, missed], ...read(owner).filter(([other]) => other !== id)].slice(0, KEPT)));
    },
    of: (owner: string | null | undefined, id: string): T[] => (owner ? read(owner).find(([one]) => one === id)?.[1] ?? [] : []),
  };
}

const words = kept<HeardWord>('game_misses', word => typeof word?.chamorro === 'string' && typeof word?.english === 'string');
const questions = kept<MissedQuestion>('trivia_misses', one => typeof one?.question === 'string' && typeof one?.said === 'string');

export const keepGameMisses = (owner: string, id: string, missed: HeardWord[]) =>
  words.keep(owner, id, missed.map(({ chamorro, english, card }) => ({ chamorro, english, ...(card && { card }) })));
export const gameMisses = words.of;
export const keepMissedQuestions = questions.keep;
export const missedQuestions = questions.of;
