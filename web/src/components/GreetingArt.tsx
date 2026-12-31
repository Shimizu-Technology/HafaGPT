import type { ReactNode } from 'react';
import { Spot, Sticker, type SpotName } from './SpotArt';

/** Drawn for the Greetings cards only, in the same set as SpotArt, so the rest of the site doesn't load them. */
const INK = '#3A2A1D';
const CORAL = '#D84639';
const GOLD = '#F5C443';
const TEAL = '#5DAFB0';
const PAPER = '#FFF8F0';

const smile = (x: number, y: number) => (
  <>
    <circle cx={x - 9} cy={y - 5} r="3" fill={INK} stroke="none" /><circle cx={x + 9} cy={y - 5} r="3" fill={INK} stroke="none" />
    <path d={`M${x - 11} ${y + 6} Q${x} ${y + 17} ${x + 11} ${y + 6}`} fill="none" />
  </>
);
const nameTag = (line: ReactNode) => (
  <>
    <path d="M38 6 L48 24 L58 6" fill="none" stroke={TEAL} strokeWidth="6" />
    <rect x="10" y="24" width="76" height="60" rx="9" fill={PAPER} />
    <path d="M10 44 V33 a9 9 0 0 1 9 -9 H77 a9 9 0 0 1 9 9 V44 Z" fill={CORAL} />
    {line}
  </>
);

const DRAWINGS: Record<string, SpotName | ReactNode> = {
  'Håfa Adai': 'hand',
  'Håfa tatatmånu hao?': (
    <>
      <path d="M20 10 H76 a10 10 0 0 1 10 10 V58 a10 10 0 0 1 -10 10 H46 L28 86 V68 H20 a10 10 0 0 1 -10 -10 V20 a10 10 0 0 1 10 -10 Z" fill="#88D5D6" />
      {smile(48, 37)}
    </>
  ),
  "Maolek ha' yu'": (
    <>
      <circle cx="48" cy="48" r="38" fill={GOLD} />
      {smile(48, 48)}
    </>
  ),
  "Si Yu'os Ma'åse'": <path d="M48 84 C14 60 8 42 12 28 C18 10 40 10 48 28 C56 10 78 10 84 28 C88 42 82 60 48 84 Z" fill={CORAL} />,
  'Buenas dias': (
    <>
      <path d="M22 60 a26 26 0 0 1 52 0 Z" fill={GOLD} />
      <path d="M48 14 V24 M16 28 L23 35 M80 28 L73 35 M4 54 H12 M84 54 H92" fill="none" />
      <path d="M6 60 H90 V80 a6 6 0 0 1 -6 6 H12 a6 6 0 0 1 -6 -6 Z" fill={TEAL} />
      <path d="M20 73 q6 -5 12 0 t12 0 M56 73 q6 -5 12 0" fill="none" stroke={PAPER} />
    </>
  ),
  Adios: (
    <>
      <rect x="16" y="8" width="50" height="78" rx="3" fill="#88D5D6" />
      <path d="M16 8 L44 18 V94 L16 86 Z" fill={CORAL} /><circle cx="37" cy="54" r="2.5" fill={INK} stroke="none" />
      <path d="M56 50 H88 M77 39 L88 50 L77 61" fill="none" strokeWidth="5" />
    </>
  ),
  "Asta agupa'": 'calendar',
  "Håyi na'ån-mu?": nameTag(<><path d="M41 58 C41 49 55 49 55 58 C55 64 48 63 48 69" fill="none" strokeWidth="4" /><circle cx="48" cy="76" r="2.5" fill={INK} stroke="none" /></>),
  "I na'ån-hu si...": nameTag(<path d="M24 64 c5 -12 10 -10 9 0 c4 -10 10 -8 9 0 c5 -10 10 -8 10 0 c5 -6 9 -4 12 0 M24 75 H72" fill="none" />),
  "Kao siña un ayuda yu'?": (
    <>
      <circle cx="48" cy="48" r="38" fill={PAPER} />
      <path d="M36 12 a38 38 0 0 1 24 0 L54 32 a17 17 0 0 0 -12 0 Z M84 36 a38 38 0 0 1 0 24 L64 54 a17 17 0 0 0 0 -12 Z M60 84 a38 38 0 0 1 -24 0 L42 64 a17 17 0 0 0 12 0 Z M12 60 a38 38 0 0 1 0 -24 L32 42 a17 17 0 0 0 0 12 Z" fill={CORAL} />
      <circle cx="48" cy="48" r="17" fill="#88D5D6" />
    </>
  ),
  Hunggan: <><circle cx="48" cy="48" r="38" fill="#5F9A57" /><path d="M30 50 L43 63 L67 35" fill="none" stroke={PAPER} strokeWidth="9" /></>,
  'Buenas tåtdes': <><circle cx="48" cy="48" r="22" fill={GOLD} /><path d="M48 8 V16 M48 80 V88 M8 48 H16 M80 48 H88 M20 20 L25 25 M71 71 L76 76 M76 20 L71 25 M25 71 L20 76" fill="none" strokeWidth="5" /></>,
  'Buenas noches': (
    <>
      <rect x="8" y="8" width="80" height="80" rx="14" fill="#2B4C6B" />
      <path d="M54 22 C38 26 30 42 36 56 C42 70 58 76 72 66 C54 66 44 44 54 22 Z" fill={GOLD} />
      <path d="M70 26 h.1 M76 44 h.1 M24 32 h.1 M26 72 h.1" fill="none" stroke={PAPER} strokeWidth="5" />
    </>
  ),
  "Åhe'": <><circle cx="48" cy="48" r="38" fill={CORAL} /><path d="M34 34 L62 62 M62 34 L34 62" fill="none" stroke={PAPER} strokeWidth="9" /></>,
};

/** The picture for a Greetings card. Other decks have none yet. */
export function GreetingArt({ phrase, className }: { phrase: string; className?: string }) {
  const drawing = DRAWINGS[phrase];
  if (!drawing) return null;
  return typeof drawing === 'string' ? <Spot name={drawing as SpotName} className={className} /> : <Sticker className={className}>{drawing}</Sticker>;
}

export const hasGreetingArt = (phrase: string) => phrase in DRAWINGS;
