import { browserStorage, tabStorage } from './browserStorage';

/**
 * The last words someone opened in the dictionary, newest first. Each account has its own in this browser.
 * A visitor's stay in the tab, like their lesson, and go when someone signs in.
 */
const key = (owner?: string) => `hafagpt_recent_words_v1_${owner ?? 'guest'}`;
const storage = (owner?: string) => (owner ? browserStorage : tabStorage);
const KEPT = 8;
export interface RecentWord { id: string; chamorro: string }

export function recentWords(owner?: string): RecentWord[] {
  try {
    const all: unknown = JSON.parse(storage(owner).get(key(owner)) ?? '[]');
    return Array.isArray(all) ? all.filter((one): one is RecentWord => typeof one?.id === 'string' && typeof one.chamorro === 'string' && !!one.chamorro).slice(0, KEPT) : [];
  } catch { return []; }
}

export const keepRecentWord = ({ id, chamorro }: RecentWord, owner?: string) =>
  storage(owner).set(key(owner), JSON.stringify([{ id, chamorro }, ...recentWords(owner).filter(one => one.id !== id)].slice(0, KEPT)));

export const clearRecentWords = (owner?: string) => storage(owner).remove(key(owner));
