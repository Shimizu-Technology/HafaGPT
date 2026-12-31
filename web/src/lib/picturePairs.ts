import type { HeardWord } from '../data/listeningWords';

export interface Board {
  /** The one or two cards that are turned and not a pair, by their place. */
  up: number[];
  /** The words whose pair is found. */
  found: HeardWord[];
  /** Times two cards were turned. */
  turns: number;
}
export const NEW_BOARD: Board = { up: [], found: [], turns: 0 };

/** Turn a card. Two that differ stay up until the next one is turned, so there is time to look. */
export function turnCard(board: Board, action: 'new' | { at: number; cards: HeardWord[] }): Board {
  if (action === 'new') return NEW_BOARD;
  const { at, cards } = action;
  const { up, found, turns } = board;
  if (found.includes(cards[at]) || (up.length === 1 && up[0] === at)) return board;
  if (up.length !== 1) return { ...board, up: [at] }; // Also for one of the two that are up: it stays, and the other goes
  return cards[up[0]] === cards[at]
    ? { up: [], found: [...found, cards[at]], turns: turns + 1 }
    : { up: [up[0], at], found, turns: turns + 1 };
}

export const pairsScore = (turns: number, seconds: number, pairs: number) =>
  Math.max(0, pairs * 100 - Math.max(0, turns - pairs) * 10 - Math.floor(seconds / 10) * 5);

export const pairsStars = (turns: number, pairs: number) => (pairs / turns >= 0.8 ? 3 : pairs / turns >= 0.5 ? 2 : 1);

/** The whole seconds since a game began. Never below zero, even when the device's clock was set back meanwhile. */
export const secondsSince = (start: number) => Math.max(0, Math.floor((Date.now() - start) / 1000));

export const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
