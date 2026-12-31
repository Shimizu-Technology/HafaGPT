import type { PlayWord } from '../hooks/useGameWords';
import { wrongMeanings, type WordCard } from './cardMeanings';

export const CATCH_SECONDS = 60;
export const HEARTS = 3;
const MATCHES = 0.65; // This many of the pairs match

export interface CatchPair {
  id: number;
  word: PlayWord;
  /** The meaning shown, which may belong to another word. */
  shown: string;
  matches: boolean;
  /** Where it flies in and out, in hundredths of the sky. */
  from: [number, number];
  to: [number, number];
  /** The part of its way it goes in a sixtieth of a second. */
  speed: number;
}

export interface CatchGame {
  pairs: CatchPair[];
  /** The pair answered last, and whether that was right. */
  answered: { pair: CatchPair; right: boolean } | null;
  caught: number;
  wrong: number;
  /** Matching pairs that were let go. */
  passed: number;
  /** Pairs that don't match and were seen through. */
  refused: number;
  streak: number;
  best: number;
  score: number;
  missed: PlayWord[];
}
export const NO_CATCH: CatchGame = { pairs: [], answered: null, caught: 0, wrong: 0, passed: 0, refused: 0, streak: 0, best: 0, score: 0, missed: [] };
export type CatchMove = 'start' | 'next' | { add: CatchPair } | { take: number; stays: boolean } | { refuse: number } | { gone: number[] };

const asCard = ({ chamorro, english, also_means }: PlayWord): WordCard => ({ front: chamorro, back: english, also_means });
const between = () => 20 + Math.random() * 60;

/** A word with its meaning, or with one that is wrong for it. Null when the topic has no wrong one to show. */
export function dealPair(words: PlayWord[], id: number, second: number, before?: PlayWord): CatchPair | null {
  const others = words.length > 1 ? words.filter(word => word !== before) : words;
  const matches = Math.random() < MATCHES;
  const word = others[Math.floor(Math.random() * others.length)];
  const shown = matches ? word.english : wrongMeanings(asCard(word), words.map(asCard), 1)[0];
  if (!shown) return null;
  const paths: [[number, number], [number, number]][] = [[[-15, between()], [115, between()]], [[115, between()], [-15, between()]], [[between(), -15], [between(), 115]], [[between(), 115], [between(), -15]]];
  const [from, to] = paths[Math.floor(Math.random() * paths.length)];
  return { id, word, shown, matches, from, to, speed: speedAt(second) + Math.random() * 0.001 };
}

/** The pairs come in a little faster and a little closer together with every second. */
export const speedAt = (second: number) => Math.min(0.003 + second * 0.00005, 0.006);
export const waitAt = (second: number) => Math.max(3000 - second * 15, 1500);
export const isOver = ({ wrong }: CatchGame) => wrong >= HEARTS;
export const catchStars = (caught: number) => (caught >= 20 ? 3 : caught >= 10 ? 2 : 1);

const again = (missed: PlayWord[], words: PlayWord[]) => words.reduce((all, word) => (all.includes(word) ? all : [...all, word]), missed);

export function catchWords(game: CatchGame, move: CatchMove): CatchGame {
  if (move === 'start') return NO_CATCH;
  if (move === 'next') return { ...game, pairs: [], answered: null };
  if ('add' in move) return { ...game, pairs: [...game.pairs, move.add] };
  if ('gone' in move) {
    const letGo = game.pairs.filter(pair => pair.matches && move.gone.includes(pair.id));
    return {
      ...game, pairs: game.pairs.filter(pair => !move.gone.includes(pair.id)),
      ...(letGo.length > 0 && { streak: 0, passed: game.passed + letGo.length, missed: again(game.missed, letGo.map(pair => pair.word)) }),
    };
  }
  const id = 'take' in move ? move.take : move.refuse;
  const pair = game.pairs.find(one => one.id === id);
  if (!pair || isOver(game) || ('refuse' in move || move.stays ? game.answered : false)) return game; // Each pair counts once
  if ('refuse' in move) {
    return pair.matches ? { ...game, answered: { pair, right: false }, streak: 0, passed: game.passed + 1, missed: again(game.missed, [pair.word]) } : { ...game, answered: { pair, right: true }, refused: game.refused + 1 };
  }
  const pairs = move.stays ? game.pairs : game.pairs.filter(one => one !== pair);
  if (!pair.matches) return { ...game, pairs, answered: { pair, right: false }, streak: 0, wrong: game.wrong + 1, missed: again(game.missed, [pair.word]) };
  const streak = game.streak + 1;
  return { ...game, pairs, answered: { pair, right: true }, caught: game.caught + 1, score: game.score + 100 + game.streak * 10, streak, best: Math.max(game.best, streak) };
}
