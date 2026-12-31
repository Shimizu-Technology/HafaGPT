import type { ReactNode } from 'react';
import { Spot, Sticker, type SpotName } from '../SpotArt';

const CORAL = '#D84639';
const GOLD = '#F5C443';
const TEAL = '#5DAFB0';
const SEA = '#88D5D6';
const PAPER = '#FFF8F0';
const LEAF = '#5F9A57';

const fish = (x: number, y: number) => <g transform={`translate(${x} ${y})`}><path d="M2 10 C8 0 20 0 26 10 L34 3 V19 L26 12 C20 21 8 21 2 10 Z" fill={CORAL} strokeWidth="2.5" /><path d="M10 9 h.1" strokeWidth="4" /></g>;
const tile = (x: number, y: number, fill: string, turn = 0) => <rect x={x} y={y} width="26" height="26" rx="6" fill={fill} transform={turn ? `rotate(${turn} ${x + 13} ${y + 13})` : undefined} />;
const PETAL = 'M48 46 C28 34 30 6 48 6 C66 6 68 34 48 46 Z';

/** What a game is about, for someone who picks by the picture. */
const GAMES: Record<string, SpotName | ReactNode> = {
  'sound-match': (
    <>
      <path d="M8 36 H24 L46 16 V80 L24 60 H8 Z" fill={GOLD} />
      <path d="M58 36 a17 17 0 0 1 0 24 M68 26 a31 31 0 0 1 0 44 M78 16 a45 45 0 0 1 0 64" fill="none" stroke={CORAL} strokeWidth="6" />
    </>
  ),
  'picture-pairs': (
    <>
      <g transform="rotate(-7 26 50)"><rect x="4" y="18" width="42" height="60" rx="7" fill={PAPER} />{fish(8, 38)}</g>
      <g transform="rotate(7 70 50)"><rect x="50" y="18" width="42" height="60" rx="7" fill={PAPER} />{fish(54, 38)}</g>
    </>
  ),
  'color-touch': 'colors',
  'number-tap': 'numbers',
  'simon-says': 'body',
  memory: 'cards',
  scramble: <>{tile(6, 42, GOLD, -14)}{tile(36, 18, CORAL, 10)}{tile(38, 56, PAPER, -6)}{tile(66, 34, TEAL, 16)}</>,
  hangman: (
    <>
      {[0, 72, 144, 216, 288].map(turn => <path key={turn} d={PETAL} transform={`rotate(${turn} 48 48)`} fill={CORAL} />)}
      <path d="M48 48 L64 26" fill="none" stroke={GOLD} strokeWidth="6" /><circle cx="65" cy="24" r="5" fill={GOLD} strokeWidth="2" />
    </>
  ),
  falling: <>{tile(8, 8, SEA)}{tile(38, 34, GOLD)}{tile(64, 10, PAPER)}<path d="M51 66 V86 M42 78 L51 88 L60 78 M21 42 V56 M77 44 V58" fill="none" strokeWidth="5" /></>,
  catch: (
    <>
      {tile(36, 6, CORAL, 12)}
      <path d="M12 46 H84 L74 88 H22 Z" fill="#C48D59" /><path d="M16 60 H80 M20 74 H76 M34 46 L38 88 M62 46 L58 88" fill="none" strokeWidth="2.5" /><path d="M8 46 H88" fill="none" strokeWidth="6" />
    </>
  ),
  wordle: <>{tile(6, 6, LEAF)}{tile(35, 6, PAPER)}{tile(64, 6, GOLD)}{tile(6, 35, LEAF)}{tile(35, 35, GOLD)}{tile(64, 35, PAPER)}{tile(6, 64, LEAF)}{tile(35, 64, LEAF)}{tile(64, 64, LEAF)}</>,
  trivia: 'questions',
};

export function GameSpot({ to, className }: { to: string; className?: string }) {
  const drawing = GAMES[to.split('/').pop()!];
  return typeof drawing === 'string' ? <Spot name={drawing as SpotName} className={className} /> : <Sticker className={className}>{drawing}</Sticker>;
}
