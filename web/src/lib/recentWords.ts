import { browserStorage } from './browserStorage';

/** The last words someone opened in the dictionary, newest first. They stay in this browser, with or without an account. */
const KEY = 'hafagpt_recent_words_v1';
const KEPT = 8;
export interface RecentWord { id: string; chamorro: string }

export function recentWords(): RecentWord[] {
  try {
    const all: unknown = JSON.parse(browserStorage.get(KEY) ?? '[]');
    return Array.isArray(all) ? all.filter((one): one is RecentWord => typeof one?.id === 'string' && typeof one.chamorro === 'string' && !!one.chamorro).slice(0, KEPT) : [];
  } catch { return []; }
}

export const keepRecentWord = ({ id, chamorro }: RecentWord) =>
  browserStorage.set(KEY, JSON.stringify([{ id, chamorro }, ...recentWords().filter(one => one.id !== id)].slice(0, KEPT)));

export const clearRecentWords = () => browserStorage.remove(KEY);
