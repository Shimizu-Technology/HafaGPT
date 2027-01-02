import type { PlayWord } from '../hooks/useGameWords';

/** The Chamorro letters. A word that needs any other can't be guessed, so it isn't asked. */
export const GUESS_LETTERS = [..."ABCDEFGHIJKLMNÑOPRSTUVWY'Å"];
export const TRIES = 6;

export interface GuessGame {
  words: PlayWord[];
  at: number;
  /** Letters tried or shown for this word. */
  tried: string[];
  right: number;
  score: number;
  hints: number;
  /** The words that weren't found. */
  missed: PlayWord[];
}
export const NO_GUESSES: GuessGame = { words: [], at: 0, tried: [], right: 0, score: 0, hints: 0, missed: [] };

export type GuessMove = { words: PlayWord[] } | { letter: string; hint?: boolean } | 'next';

const isLetter = (sign: string) => sign !== '-' && sign !== ' ';
export const spelled = ({ words, at }: GuessGame) => [...(words[at]?.chamorro ?? '').toUpperCase()];
export const hidden = (game: GuessGame) => spelled(game).filter(sign => isLetter(sign) && !game.tried.includes(sign));
export const triesLeft = (game: GuessGame) => TRIES - game.tried.filter(letter => !spelled(game).includes(letter)).length;
export const isOver = (game: GuessGame) => hidden(game).length === 0 || triesLeft(game) === 0;

export function guess(game: GuessGame, move: GuessMove): GuessGame {
  if (move === 'next') return { ...game, at: game.at + 1, tried: [] };
  if ('words' in move) return { ...NO_GUESSES, words: move.words };
  if (isOver(game) || game.tried.includes(move.letter)) return game;
  const after = { ...game, tried: [...game.tried, move.letter], hints: game.hints + (move.hint ? 1 : 0) };
  return !triesLeft(after) ? { ...after, missed: [...game.missed, game.words[game.at]] }
    : hidden(after).length ? after
    : { ...after, right: game.right + 1, score: game.score + Math.max(50, (triesLeft(after) + 1) * 100 - after.hints * 25) };
}

export const guessStars = (right: number) => (right >= 5 ? 3 : right >= 3 ? 2 : 1);
