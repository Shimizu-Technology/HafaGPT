import type { PlayWord } from '../hooks/useGameWords';
import { wrongMeanings, type WordCard } from './cardMeanings';
import { shuffle } from './listenRounds';

export const FALL_WORDS = 30;
export const HEARTS = 3;
export const CHOICES = 4;
const LEVEL_WORDS = 5;

export interface FallRound { word: PlayWord; at: number; options: string[] }

export interface FallGame {
  round: FallRound | null;
  /** Words already shown, so none comes back before the others had a turn. */
  used: number[];
  result: 'right' | 'wrong' | 'landed' | null;
  picked: string | null;
  right: number;
  missed: PlayWord[];
  streak: number;
  score: number;
}
export const NO_FALL: FallGame = { round: null, used: [], result: null, picked: null, right: 0, missed: [], streak: 0, score: 0 };
export type FallMove = { start: FallRound } | { next: FallRound } | { pick: string } | 'land';

const asCard = ({ chamorro, english, also_means }: PlayWord): WordCard => ({ front: chamorro, back: english, also_means });

/** A word that hasn't been shown yet, with its meaning among three others that would be wrong for it. */
export function dealWord(words: PlayWord[], { used, round }: Pick<FallGame, 'used' | 'round'>): FallRound {
  const all = words.map((_, at) => at);
  const fresh = all.filter(at => !used.includes(at));
  // Once every word had its turn, any of them can come but the one that was just there.
  const [at] = shuffle(fresh.length ? fresh : all.filter(one => one !== round?.at));
  const word = words[at];
  return { word, at, options: shuffle([word.english, ...wrongMeanings(asCard(word), words.map(asCard), CHOICES - 1)]) };
}

/** Five words to a level. The thirtieth ends the game, so it doesn't open another. */
export const levelOf = (right: number) => 1 + Math.floor(Math.min(right, FALL_WORDS - 1) / LEVEL_WORDS);
/** How far a word falls in a sixtieth of a second, in hundredths of the way down. */
export const speedOf = (level: number) => (0.15 + 0.03 * (level - 1)) / 0.85;
export const isOver = ({ right, missed }: FallGame) => right >= FALL_WORDS || missed.length >= HEARTS;
export const fallStars = (right: number) => (right >= 10 ? 3 : right >= 5 ? 2 : 1);

export function fall(game: FallGame, move: FallMove): FallGame {
  if (move !== 'land' && 'start' in move) return { ...NO_FALL, round: move.start, used: [move.start.at] };
  if (move !== 'land' && 'next' in move) {
    const { at } = move.next;
    return { ...game, round: move.next, used: game.used.includes(at) ? [at] : [...game.used, at], result: null, picked: null };
  }
  if (!game.round || game.result) return game; // Each word counts once, also when a tap and the ground come together
  const { word } = game.round;
  const picked = move === 'land' ? null : move.pick;
  if (picked === word.english) return { ...game, picked, result: 'right', right: game.right + 1, score: game.score + 100 + game.streak * 25, streak: game.streak + 1 };
  return { ...game, picked, result: picked === null ? 'landed' : 'wrong', missed: [...game.missed, word], streak: 0 };
}
