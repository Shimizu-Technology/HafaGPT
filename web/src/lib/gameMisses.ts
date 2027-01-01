import type { HeardWord } from '../data/listeningWords';
import { browserStorage } from './browserStorage';

/** The server keeps a game's score, not its words. So the missed ones stay in this browser, by account and result. */
const key = (owner: string) => `hafagpt_game_misses_v1_${owner}`;
const KEPT = 60;
type Kept = [id: string, words: HeardWord[]][];

function read(owner: string): Kept {
  try {
    const all: unknown = JSON.parse(browserStorage.get(key(owner)) ?? '[]');
    return Array.isArray(all) ? all.filter((one): one is Kept[number] => Array.isArray(one) && typeof one[0] === 'string' && Array.isArray(one[1])
      && one[1].every(word => typeof word?.chamorro === 'string' && typeof word?.english === 'string')) : [];
  } catch { return []; }
}

export function keepGameMisses(owner: string, id: string, words: HeardWord[]) {
  if (!words.length) return;
  const mine = words.map(({ chamorro, english, card }) => ({ chamorro, english, ...(card && { card }) }));
  browserStorage.set(key(owner), JSON.stringify([[id, mine], ...read(owner).filter(([other]) => other !== id)].slice(0, KEPT)));
}

export const gameMisses = (owner: string | null | undefined, id: string): HeardWord[] => (owner ? read(owner).find(([one]) => one === id)?.[1] ?? [] : []);
