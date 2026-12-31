import type { PlayWord } from '../hooks/useGameWords';
import { scrambleLetters } from './gameRound';

export const SCRAMBLE_WORDS = 5;
/** Two rows of tiles on a phone. */
export const MOST_LETTERS = 14;

/** Letters and the glottal stop get a tile. Spaces, hyphens and question marks are already in their place. */
export const isTile = (sign: string) => /[\p{L}']/u.test(sign);
const tilesOf = (word: string) => [...word.toUpperCase()].filter(isTile);

export interface ScrambleGame {
  words: PlayWord[];
  at: number;
  tiles: string[];
  /** The tiles used, in order. */
  picked: number[];
  /** Each word has one hint. */
  hint: boolean;
  result: 'right' | 'wrong' | null;
  right: number;
  streak: number;
  score: number;
}
export const NO_SCRAMBLE: ScrambleGame = { words: [], at: 0, tiles: [], picked: [], hint: false, result: null, right: 0, streak: 0, score: 0 };

export type ScrambleMove = { words: PlayWord[]; mix: number } | { next: number } | { mix: number } | { tap: number } | { letter: string } | 'undo' | 'hint' | 'check' | 'skip';

/** The same number always gives the same order, so a repeated update deals the same tiles. */
const seeded = (seed: number) => () => { seed = (seed * 16807 + 11) % 2147483647; return seed / 2147483647; };
const deal = (word: string, seed: number) => scrambleLetters(tilesOf(word).join(''), seeded(seed));
const plain = (letter: string) => letter.normalize('NFD').replace(/\p{M}/gu, '');

export const isFull = (game: ScrambleGame) => game.picked.length === game.tiles.length;

/** Puts the next right letter in its place. When a wrong one sits there, that one goes back, or to where the right one was. */
function hint(game: ScrambleGame): ScrambleGame {
  const word = tilesOf(game.words[game.at].chamorro);
  const place = word.findIndex((letter, at) => game.tiles[game.picked[at]] !== letter);
  if (game.hint || place < 0) return game;
  const isRight = (tile: string) => tile === word[place];
  const free = game.tiles.findIndex((tile, at) => isRight(tile) && !game.picked.includes(at));
  const later = game.picked.findIndex((at, spot) => spot > place && isRight(game.tiles[at]));
  const picked = [...game.picked];
  if (free < 0) picked[later] = picked[place];
  picked[place] = free < 0 ? game.picked[later] : free;
  return { ...game, picked, hint: true };
}

export function scramble(game: ScrambleGame, move: ScrambleMove): ScrambleGame {
  if (typeof move === 'object') {
    if ('words' in move) return { ...NO_SCRAMBLE, words: move.words, tiles: deal(move.words[0].chamorro, move.mix) };
    if ('next' in move) return { ...game, at: game.at + 1, tiles: deal(game.words[game.at + 1].chamorro, move.next), picked: [], hint: false, result: null };
  }
  if (game.result) return game;
  if (move === 'undo') return { ...game, picked: game.picked.slice(0, -1) };
  if (move === 'hint') return hint(game);
  if (move === 'skip') return { ...game, result: 'wrong', streak: 0 };
  if (move === 'check') {
    if (!isFull(game)) return game;
    return game.picked.map(at => game.tiles[at]).join('') === tilesOf(game.words[game.at].chamorro).join('')
      ? { ...game, result: 'right', right: game.right + 1, score: game.score + 100 + game.streak * 25, streak: game.streak + 1 }
      : { ...game, result: 'wrong', streak: 0 };
  }
  if ('mix' in move) return { ...game, tiles: deal(game.words[game.at].chamorro, move.mix), picked: [] };
  if ('tap' in move) return { ...game, picked: game.picked.includes(move.tap) ? game.picked.filter(at => at !== move.tap) : [...game.picked, move.tap] };
  // Typed: that letter, or the same one with a mark, for a keyboard without å and ñ.
  const free = (same: (tile: string) => boolean) => game.tiles.findIndex((tile, at) => !game.picked.includes(at) && same(tile));
  const exact = free(tile => tile === move.letter), at = exact >= 0 ? exact : free(tile => plain(tile) === move.letter);
  return at < 0 ? game : { ...game, picked: [...game.picked, at] };
}

export const scrambleStars = (right: number) => (right / SCRAMBLE_WORDS >= .8 ? 3 : right / SCRAMBLE_WORDS >= .6 ? 2 : 1);
