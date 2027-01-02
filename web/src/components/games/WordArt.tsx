import type { ReactNode } from 'react';
import type { HeardWord } from '../../data/listeningWords';
import { cardArt } from '../CardArt';
import { Sticker } from '../SpotArt';

const INK = '#3A2A1D';
const PAPER = '#FFF8F0';
const CORAL = '#D84639';
const GOLD = '#F5C443';
const LEAF = '#5F9A57';
const WOOD = '#A8703F';

/** Words that are in a game and on no card yet, by their English side. */
const EXTRA: Record<string, ReactNode> = {
  'Green banana': (
    <>
      <path d="M58 12 C64 48 48 72 14 74 C8 84 22 92 40 90 C74 86 90 52 74 14 Z" fill="#8FC06A" />
      <path d="M58 12 L56 4 H72 L74 14 Z" fill={WOOD} /><path d="M66 22 C70 54 56 76 28 82" fill="none" strokeWidth="2.5" />
    </>
  ),
  Mango: (
    <>
      <path d="M50 20 C76 16 92 36 88 58 C84 80 62 92 40 88 C16 84 6 64 14 46 C20 32 34 24 50 20 Z" fill="#F2A33A" />
      <path d="M50 20 C76 16 92 36 88 58 C80 50 66 46 58 38 C52 32 50 26 50 20 Z" fill="#E4694A" />
      <path d="M50 20 L52 8" fill="none" strokeWidth="5" /><path d="M52 12 C62 0 80 2 88 12 C76 20 62 20 52 12 Z" fill={LEAF} />
    </>
  ),
  Egg: <><path d="M48 8 C68 8 82 38 82 58 C82 78 68 90 48 90 C28 90 14 78 14 58 C14 38 28 8 48 8 Z" fill="#FFF3E0" /><path d="M30 46 C32 36 36 28 42 24" fill="none" stroke="#fff" strokeWidth="6" /></>,
  'Citrus-cured meat': (
    <>
      <path d="M8 46 H88 C88 70 72 86 48 86 C24 86 8 70 8 46 Z" fill="#3D7273" />
      <path d="M16 46 C14 34 24 28 32 32 C36 22 50 22 54 31 C62 26 72 30 70 39 C78 38 82 42 80 46 Z" fill="#E9B98A" />
      <path d="M30 40 h.1 M44 34 h.1 M58 42 h.1" stroke={CORAL} strokeWidth="7" /><path d="M38 42 l5 -4 M62 34 l4 4" stroke={LEAF} strokeWidth="5" />
      <path d="M66 12 A17 17 0 0 1 90 36 Z" fill={GOLD} /><path d="M74 20 L84 24 M78 24 L80 14" fill="none" strokeWidth="2" />
    </>
  ),
  Delicious: (
    <>
      <circle cx="48" cy="48" r="40" fill={GOLD} />
      <path d="M22 40 q8 -9 16 0 M58 40 q8 -9 16 0" fill="none" strokeWidth="4" />
      <path d="M52 68 C52 86 74 86 72 62 Z" fill={CORAL} /><path d="M24 56 Q48 80 74 56" fill="none" strokeWidth="4" />
    </>
  ),
  'Palm tree': (
    <>
      <path d="M44 90 C40 70 42 52 48 36 H56 C52 54 52 72 58 90 Z" fill={WOOD} />
      <path d="M52 36 C40 14 20 14 6 30 C24 28 38 32 52 36 Z M52 36 C62 12 84 14 92 30 C76 28 66 32 52 36 Z" fill={LEAF} />
      <path d="M52 36 C34 32 16 42 12 60 C26 50 40 44 52 36 Z M52 36 C70 32 88 44 90 60 C76 50 64 44 52 36 Z M52 36 C44 20 48 8 56 4 C62 14 60 26 52 36 Z" fill="#7DB36F" />
      <circle cx="46" cy="42" r="5" fill="#7A4A2B" /><circle cx="58" cy="43" r="5" fill="#7A4A2B" />
    </>
  ),
};

/** A number as people write it, next to that many dots, so nobody has to count them. */
const numeral = (count: number) => (
  <>
    <text x="23" y={count > 9 ? 61 : 70} textAnchor="middle" fontSize={count > 9 ? 36 : 62} fontWeight="800" fill={INK} stroke="none">{count}</text>
    <rect x="52" y="2" width="42" height="92" rx="10" fill={PAPER} />
    {Array.from({ length: 10 }, (_, at) => <circle key={at} cx={at % 2 ? 82 : 64} cy={14 + Math.floor(at / 2) * 17} r="6" fill={at < count ? CORAL : 'none'} stroke={at < count ? INK : '#CDB9A6'} strokeWidth={at < count ? 3 : 2} />)}
  </>
);

const count = (card: string) => /\((\d+)\)$/.exec(card)?.[1];
const onCard = ({ chamorro, english, card = english }: HeardWord, className?: string) => cardArt({ front: chamorro, back: card, colors: true }, className);

/** Whether a word has a picture. Every word of a listening game does (ListenGame.test), and not every word of a deck. */
export const hasArt = (word: HeardWord): boolean => Boolean(count(word.card ?? word.english) || EXTRA[word.english] || onCard(word));

/** The picture of a word in a game. */
export function WordArt({ word, className }: { word: HeardWord; className?: string }) {
  const many = count(word.card ?? word.english);
  const extra = many ? numeral(Number(many)) : EXTRA[word.english];
  return extra ? <Sticker className={className}>{extra}</Sticker> : <>{onCard(word, className)}</>;
}
