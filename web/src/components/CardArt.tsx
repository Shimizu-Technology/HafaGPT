import type { ReactNode } from 'react';
import { colorSample } from '../lib/gloss';
import { Spot, Sticker, type SpotName } from './SpotArt';

/** Drawn for the cards only, in the same set as SpotArt, so the rest of the site doesn't load them. */
const INK = '#3A2A1D';
const CORAL = '#D84639';
const GOLD = '#F5C443';
const TEAL = '#5DAFB0';
const PAPER = '#FFF8F0';
const LEAF = '#5F9A57';
const SEA = '#88D5D6';
const SKIN = '#B57B52';
const HAIR = '#4A2E20';
const GRAY = '#D9D4CC';
const WOOD = '#A8703F';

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

/** By the Chamorro side of a greeting. */
const PHRASES: Record<string, SpotName | ReactNode> = {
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
  "Håyi na'ån-mu?": (
    // Somebody with a name tag that is still empty.
    <>
      <path d="M8 92 V84 C8 66 24 58 48 58 C72 58 88 66 88 84 V92 Z" fill={TEAL} />
      <path d="M26 38 C22 12 36 4 50 4 C66 4 76 16 71 40 Z" fill={HAIR} /><path d="M40 52 V62 Q48 70 56 62 V52 Z" fill={SKIN} /><circle cx="48" cy="36" r="21" fill={SKIN} />
      <path d="M28 32 C30 18 42 14 48 14 C58 14 66 20 68 32 C58 30 52 26 48 22 C44 28 36 32 28 32 Z" fill={HAIR} stroke="none" />
      <circle cx="40" cy="38" r="3" fill={INK} stroke="none" /><circle cx="56" cy="38" r="3" fill={INK} stroke="none" /><path d="M41 46 Q48 52 55 46" fill="none" />
      <rect x="50" y="70" width="30" height="20" rx="4" fill={PAPER} /><path d="M50 77 V74 a4 4 0 0 1 4 -4 H76 a4 4 0 0 1 4 4 V77 Z" fill={CORAL} />
    </>
  ),
  "I na'ån-hu si...": nameTag(<path d="M24 64 c5 -12 10 -10 9 0 c4 -10 10 -8 9 0 c5 -10 10 -8 10 0 c5 -6 9 -4 12 0 M24 75 H72" fill="none" />),
  "Kao siña un ayuda yu'?": (
    <>
      <circle cx="48" cy="48" r="38" fill={PAPER} />
      <path d="M36 12 a38 38 0 0 1 24 0 L54 32 a17 17 0 0 0 -12 0 Z M84 36 a38 38 0 0 1 0 24 L64 54 a17 17 0 0 0 0 -12 Z M60 84 a38 38 0 0 1 -24 0 L42 64 a17 17 0 0 0 12 0 Z M12 60 a38 38 0 0 1 0 -24 L32 42 a17 17 0 0 0 0 12 Z" fill={CORAL} />
      <circle cx="48" cy="48" r="17" fill="#88D5D6" />
    </>
  ),
  'Buenas tåtdes': <><circle cx="48" cy="48" r="22" fill={GOLD} /><path d="M48 8 V16 M48 80 V88 M8 48 H16 M80 48 H88 M20 20 L25 25 M71 71 L76 76 M76 20 L71 25 M25 71 L20 76" fill="none" strokeWidth="5" /></>,
  'Buenas noches': (
    <>
      <rect x="8" y="8" width="80" height="80" rx="14" fill="#2B4C6B" />
      <path d="M54 22 C38 26 30 42 36 56 C42 70 58 76 72 66 C54 66 44 44 54 22 Z" fill={GOLD} />
      <path d="M70 26 h.1 M76 44 h.1 M24 32 h.1 M26 72 h.1" fill="none" stroke={PAPER} strokeWidth="5" />
    </>
  ),
};

const eyes = (y: number, apart = 8) => <><circle cx={48 - apart} cy={y} r="2.8" fill={INK} stroke="none" /><circle cx={48 + apart} cy={y} r="2.8" fill={INK} stroke="none" /></>;
/** A head and shoulders. `behind` is drawn before the face and `hair` over it. */
const person = ({ top, behind, hair, more }: { top: string; behind?: ReactNode; hair: ReactNode; more?: ReactNode }) => (
  <>
    {behind}
    <path d="M14 90 C14 70 30 64 48 64 C66 64 82 70 82 90 Z" fill={top} />
    <path d="M41 58 V66 C41 72 55 72 55 66 V58" fill={SKIN} />
    <circle cx="48" cy="40" r="22" fill={SKIN} />
    {eyes(41)}<path d="M40 49 Q48 56 56 49" fill="none" />
    {hair}{more}
  </>
);
const flower = (x: number, y: number) => <><circle cx={x} cy={y} r="7" fill={CORAL} /><circle cx={x} cy={y} r="2" fill={GOLD} stroke="none" /></>;
const shortHair = (color: string) => <path d="M25 40 C22 16 40 12 50 13 C68 13 74 26 71 40 C67 34 66 30 62 27 C52 33 36 32 31 28 C29 32 28 35 25 40 Z" fill={color} />;
const HEART = 'M48 84 C14 60 8 42 12 28 C18 10 40 10 48 28 C56 10 78 10 84 28 C88 42 82 60 48 84 Z';
const EYE = <><path d="M6 50 C22 24 74 24 90 50 C74 74 22 74 6 50 Z" fill={PAPER} /><circle cx="48" cy="49" r="16" fill="#8A5A34" /><circle cx="48" cy="49" r="7" fill={INK} stroke="none" /><circle cx="53" cy="44" r="3.5" fill={PAPER} stroke="none" /><path d="M20 28 L15 20 M36 21 L34 11 M60 21 L62 11 M76 28 L81 20" fill="none" /></>;
const EAR = <><path d="M24 46 C20 20 38 8 54 10 C74 12 80 32 72 46 C66 56 62 58 60 70 C58 84 42 92 34 80" fill={SKIN} /><path d="M34 80 C28 66 24 56 24 46" fill={SKIN} /><path d="M36 42 C34 28 44 20 54 23 C64 26 64 38 58 44 C52 50 46 48 46 56 C46 62 42 66 38 64" fill="none" /></>;
const WAVES = <path d="M6 66 q7 -7 14 0 t14 0 t14 0 t14 0 t14 0 t14 0 V88 H6 Z" fill={SEA} />;
const CLOUD = <path d="M24 52 C10 52 8 34 22 32 C22 16 46 12 51 26 C64 18 78 28 73 39 C86 40 84 52 73 52 Z" fill={GRAY} />;
const LEG = '#EE9A3C';

/** The dots of a ten frame: five across, two rows. */
const dots = (count: number) => (
  <>
    <rect x="4" y="22" width="88" height="52" rx="10" fill={PAPER} />
    {Array.from({ length: 10 }, (_, at) => <circle key={at} cx={16 + (at % 5) * 16} cy={at < 5 ? 37 : 59} r="6.5" fill={at < count ? CORAL : 'none'} stroke={at < count ? INK : '#CDB9A6'} strokeWidth={at < count ? 3 : 2} />)}
  </>
);
const arrow = (turn: number) => <g transform={`rotate(${turn} 48 48)`}><path d="M10 36 H50 V16 L88 48 L50 80 V60 H10 Z" fill={TEAL} /></g>;

/** A head that moves: up and down for yes, from side to side for no. A check mark or a cross would look like the answer to a game. */
const head = (mouth: string, arrows: string) => (
  <>
    <g transform="translate(0 8)"><circle cx="48" cy="40" r="22" fill={SKIN} />{eyes(41)}<path d={mouth} fill="none" />{shortHair(HAIR)}</g>
    <path d={arrows} fill="none" stroke={CORAL} strokeWidth="6" />
  </>
);

/** By the meaning side, written exactly as the guided decks write it. A word nobody could draw is not here. */
const MEANINGS: Record<string, SpotName | ReactNode> = {
  Family: 'family',
  Yes: head('M40 49 Q48 56 56 49', 'M48 16 V4 M39 12 L48 4 L57 12 M48 80 V92 M39 84 L48 92 L57 84'),
  No: head('M41 52 H55', 'M16 48 H4 M12 39 L4 48 L12 57 M80 48 H92 M84 39 L92 48 L84 57'),
  'Mother / Mom': person({ top: CORAL, behind: <path d="M24 38 C20 8 76 8 72 38 C74 54 78 62 72 70 H24 C18 62 22 54 24 38 Z" fill={HAIR} />, hair: <path d="M26 38 C26 22 38 16 50 17 C64 18 70 28 70 38 C60 36 54 32 50 25 C44 33 36 37 26 38 Z" fill={HAIR} />, more: flower(70, 27) }),
  'Father / Dad': person({ top: TEAL, hair: shortHair(HAIR), more: <path d="M38 48 C42 44 46 45 48 47 C50 45 54 44 58 48 C54 50 50 50 48 49 C46 50 42 50 38 48 Z" fill={HAIR} /> }),
  'Son / Boy / Male': person({ top: GOLD, hair: <path d="M26 36 C24 16 40 12 48 14 L52 8 L55 15 C68 17 72 28 70 36 C62 32 58 28 54 26 L50 31 L46 25 C40 31 34 34 26 36 Z" fill={HAIR} /> }),
  Daughter: person({ top: '#EF9BB4', behind: <><path d="M26 34 C10 30 8 50 16 62 C24 58 28 48 28 40 Z" fill={HAIR} /><path d="M70 34 C86 30 88 50 80 62 C72 58 68 48 68 40 Z" fill={HAIR} /></>, hair: <><path d="M26 38 C25 20 38 16 48 17 C58 16 71 20 70 38 C60 36 52 32 48 24 C44 32 36 36 26 38 Z" fill={HAIR} /><circle cx="26" cy="35" r="4" fill={CORAL} /><circle cx="70" cy="35" r="4" fill={CORAL} /></> }),
  'Sibling / Brother / Sister': (
    <>
      <path d="M4 86 C4 68 14 62 28 62 C42 62 50 68 50 86 Z" fill={GOLD} /><path d="M46 86 C46 68 54 62 68 62 C82 62 92 68 92 86 Z" fill={CORAL} />
      <path d="M52 44 C46 20 90 20 84 44 C88 56 86 62 82 64 H54 C50 62 48 56 52 44 Z" fill={HAIR} />
      <circle cx="28" cy="44" r="16" fill={SKIN} /><circle cx="68" cy="46" r="15" fill={SKIN} />
      <path d="M12 42 C10 26 22 22 30 23 C42 23 46 32 44 42 C36 38 32 36 30 32 C26 36 20 40 12 42 Z" fill={HAIR} /><path d="M53 44 C54 32 62 30 68 30 C76 30 82 34 83 44 C76 42 70 40 68 35 C64 40 60 43 53 44 Z" fill={HAIR} />
      <path d="M22 45 h.1 M34 45 h.1 M62 48 h.1 M74 48 h.1" strokeWidth="5" /><path d="M23 52 q5 4 10 0 M63 54 q5 4 10 0" fill="none" />
    </>
  ),
  'Grandmother / Grandma': person({ top: '#7A4FA3', behind: <circle cx="48" cy="13" r="10" fill={GRAY} />, hair: <path d="M26 40 C24 20 38 16 48 16 C58 16 72 20 70 40 C64 34 58 28 48 26 C38 28 32 34 26 40 Z" fill={GRAY} />, more: <><circle cx="39" cy="42" r="7.5" fill="none" /><circle cx="57" cy="42" r="7.5" fill="none" /><path d="M46.5 42 h3" fill="none" /></> }),
  'Grandfather / Grandpa': person({ top: LEAF, hair: <><path d="M26 44 C20 34 24 24 32 22 C31 30 30 36 26 44 Z" fill={GRAY} /><path d="M70 44 C76 34 72 24 64 22 C65 30 66 36 70 44 Z" fill={GRAY} /></>, more: <path d="M35 50 C40 44 46 45 48 48 C50 45 56 44 61 50 C55 54 50 53 48 51 C46 53 41 54 35 50 Z" fill={GRAY} /> }),
  'Spouse / Husband / Wife': (
    <>
      <circle cx="34" cy="56" r="22" fill="none" stroke={INK} strokeWidth="13" /><circle cx="34" cy="56" r="22" fill="none" stroke={GOLD} strokeWidth="7" />
      <circle cx="62" cy="56" r="22" fill="none" stroke={INK} strokeWidth="13" /><circle cx="62" cy="56" r="22" fill="none" stroke={GOLD} strokeWidth="7" />
      <path d="M48 26 C36 18 38 6 48 12 C58 6 60 18 48 26 Z" fill={CORAL} />
    </>
  ),
  'Female cousin': person({ top: SEA, behind: <path d="M22 36 C20 10 76 10 74 36 C82 40 82 58 70 60 H26 C14 58 14 40 22 36 Z" fill={HAIR} />, hair: <><path d="M26 38 C26 20 38 16 48 16 C58 16 70 20 70 38 C60 34 36 34 26 38 Z" fill={HAIR} /><path d="M25 30 C34 18 62 18 71 30" fill="none" stroke={GOLD} strokeWidth="5" /></> }),
  'Male cousin': person({ top: LEAF, hair: <><path d="M26 34 C24 12 72 12 70 34 Z" fill={CORAL} /><path d="M24 34 H86 C86 27 78 26 70 27" fill={CORAL} /></> }),
  Aunt: person({ top: GOLD, behind: <circle cx="66" cy="16" r="10" fill={HAIR} />, hair: <path d="M26 42 C22 20 36 16 48 16 C62 16 74 22 70 42 C68 32 58 26 44 26 C36 28 30 32 26 42 Z" fill={HAIR} />, more: <><circle cx="25" cy="50" r="3.5" fill={CORAL} /><circle cx="71" cy="50" r="3.5" fill={CORAL} /></> }),
  Uncle: person({ top: CORAL, hair: <><path d="M26 44 C26 66 38 66 48 66 C58 66 70 66 70 44 C66 52 60 50 48 50 C36 50 30 52 26 44 Z" fill={HAIR} /><path d="M42 57 Q48 61 54 57" fill="none" stroke={PAPER} />{shortHair(HAIR)}</> }),
  Child: person({ top: SEA, hair: <path d="M46 19 C40 12 50 6 52 12 C54 15 50 17 50 20" fill="none" strokeWidth="4" stroke={HAIR} /> }),

  'One (1)': dots(1), 'Two (2)': dots(2), 'Three (3)': dots(3), 'Four (4)': dots(4), 'Five (5)': dots(5),
  'Six (6)': dots(6), 'Seven (7)': dots(7), 'Eight (8)': dots(8), 'Nine (9)': dots(9), 'Ten (10)': dots(10),

  Dog: (
    <>
      <path d="M22 26 C8 24 4 44 12 58 C20 60 26 52 28 40 Z" fill="#7A4A2B" /><path d="M74 26 C88 24 92 44 84 58 C76 60 70 52 68 40 Z" fill="#7A4A2B" />
      <path d="M48 14 C70 14 76 32 74 50 C73 70 62 84 48 84 C34 84 23 70 22 50 C20 32 26 14 48 14 Z" fill="#D9A066" />
      <path d="M48 50 C62 50 66 62 60 72 C56 78 40 78 36 72 C30 62 34 50 48 50 Z" fill={PAPER} />
      {eyes(42, 12)}<path d="M41 54 H55 C55 61 41 61 41 54 Z" fill={INK} /><path d="M48 59 V66 M39 66 Q43 71 48 66 Q53 71 57 66" fill="none" />
    </>
  ),
  Cat: (
    <>
      <path d="M18 44 L18 12 L38 24 H58 L78 12 L78 44 C84 66 68 82 48 82 C28 82 12 66 18 44 Z" fill={LEG} />
      <path d="M42 25 V34 M48 25 V38 M54 25 V34" fill="none" stroke="#A85C1E" strokeWidth="4" />
      {eyes(48, 14)}<path d="M44 57 H52 L48 62 Z" fill={INK} /><path d="M48 62 V65 M40 66 Q44 71 48 65 Q52 71 56 66 M4 52 L20 56 M4 66 L20 63 M92 52 L76 56 M92 66 L76 63" fill="none" />
    </>
  ),
  Fish: 'fish',
  Bird: (
    <>
      <path d="M40 78 V90 M54 78 V90 M34 90 H46 M48 90 H60" fill="none" stroke={LEG} strokeWidth="4" />
      <path d="M62 56 L92 44 L88 66 L66 72 Z" fill="#3D7273" />
      <path d="M20 34 C22 16 48 14 52 34 C56 44 74 44 74 60 C74 76 58 82 44 82 C24 82 14 62 20 34 Z" fill={TEAL} />
      <path d="M36 54 C48 50 62 54 64 66 C52 74 38 70 36 54 Z" fill={SEA} />
      <path d="M20 32 L4 38 L20 43 Z" fill={GOLD} /><circle cx="34" cy="33" r="3.2" fill={INK} stroke="none" />
    </>
  ),
  Pig: (
    <>
      <path d="M20 34 L12 12 L36 20 Z" fill="#E37F9B" /><path d="M76 34 L84 12 L60 20 Z" fill="#E37F9B" />
      <circle cx="48" cy="50" r="34" fill="#F4B1C2" />{eyes(42, 16)}
      <ellipse cx="48" cy="58" rx="15" ry="11" fill="#E37F9B" /><path d="M43 58 h.1 M53 58 h.1" strokeWidth="6" /><path d="M40 75 Q48 80 56 75" fill="none" />
    </>
  ),
  'Carabao / Water Buffalo': (
    <>
      <path d="M32 32 C10 34 2 20 8 6 C12 18 22 20 36 20 Z" fill={PAPER} /><path d="M64 32 C86 34 94 20 88 6 C84 18 74 20 60 20 Z" fill={PAPER} />
      <path d="M26 42 C12 34 8 46 14 54 C20 56 26 52 28 48 Z M70 42 C84 34 88 46 82 54 C76 56 70 52 68 48 Z" fill="#6E6660" />
      <path d="M28 26 C38 16 58 16 68 26 C72 44 68 60 64 74 C60 90 36 90 32 74 C28 60 24 44 28 26 Z" fill="#857C75" />
      <path d="M33 68 C40 60 56 60 63 68 C64 88 32 88 33 68 Z" fill="#B8AEA5" />{eyes(44, 12)}<path d="M41 73 h.1 M55 73 h.1" strokeWidth="6" />
    </>
  ),
  Turtle: (
    <>
      <path d="M26 62 C12 60 6 74 12 82 C24 84 32 76 34 68 Z M58 66 C60 78 70 84 78 80 C80 70 72 62 64 60 Z" fill="#7DB36F" />
      <path d="M68 52 C68 40 90 36 92 50 C92 62 76 64 66 60 Z" fill="#7DB36F" />
      <path d="M8 62 C8 32 26 20 42 20 C60 20 74 34 74 62 Z" fill="#8A6A3C" /><path d="M41 20 V36 M28 46 L41 36 L55 46 L50 62 H32 Z M28 46 L12 46 M55 46 L70 46" fill="none" />
      <circle cx="83" cy="48" r="2.8" fill={INK} stroke="none" />
    </>
  ),
  Duck: (
    <>
      <path d="M8 66 C8 56 16 50 26 54 C28 46 34 44 36 40 C28 18 60 8 66 26 C70 38 60 44 60 50 C72 52 90 52 92 42 C94 68 78 84 52 84 C26 84 8 80 8 66 Z" fill={GOLD} transform="matrix(-1 0 0 1 100 0)" />
      <path d="M36 26 L14 30 C12 36 20 40 36 38 Z" fill={LEG} /><circle cx="46" cy="25" r="3.2" fill={INK} stroke="none" />
      <path d="M44 62 C52 54 66 58 68 68 C60 76 46 74 44 62 Z" fill="#EDB32B" />
    </>
  ),
  'Coconut Crab': (
    <>
      <path d="M30 56 L8 50 L4 64 M32 66 L12 68 L10 82 M66 56 L88 50 L92 64 M64 66 L84 68 L86 82" fill="none" strokeWidth="5" stroke={INK} />
      <path d="M32 44 C18 42 6 32 8 16 C16 12 20 18 20 24 C24 18 32 20 32 28 C32 34 28 36 26 36" fill="#5B6FA6" /><path d="M64 44 C78 42 90 32 88 16 C80 12 76 18 76 24 C72 18 64 20 64 28 C64 34 68 36 70 36" fill="#5B6FA6" />
      <path d="M48 34 C68 34 74 48 70 62 C66 80 58 88 48 88 C38 88 30 80 26 62 C22 48 28 34 48 34 Z" fill="#7585BA" />
      <path d="M29 66 H67 M33 76 H63 M42 35 V26 M54 35 V26" fill="none" /><circle cx="42" cy="24" r="4" fill={INK} stroke="none" /><circle cx="54" cy="24" r="4" fill={INK} stroke="none" />
    </>
  ),
  Chicken: (
    <>
      <path d="M44 80 V91 M56 80 V91 M38 91 H50 M52 91 H62" fill="none" stroke={LEG} strokeWidth="4" />
      <path d="M22 22 C18 12 28 10 30 15 C32 6 42 8 41 16 C48 12 52 20 46 26 Z" fill={CORAL} />
      <path d="M22 34 C22 18 46 18 48 36 C52 46 66 46 72 28 C88 34 90 60 78 72 C68 84 40 86 28 72 C20 62 22 48 22 34 Z" fill="#fff" />
      <path d="M22 34 L8 40 L22 45 Z" fill={GOLD} /><path d="M20 46 C14 54 24 60 27 50 Z" fill={CORAL} /><circle cx="33" cy="34" r="3.2" fill={INK} stroke="none" /><path d="M46 58 C54 54 66 58 68 66 C58 74 48 70 46 58 Z" fill={GRAY} />
    </>
  ),

  Head: person({ top: SEA, hair: shortHair(HAIR) }),
  'Eye / Eyes': EYE, 'I see / I saw': EYE,
  'Ear / Ears': EAR, 'I hear / I heard': EAR,
  Nose: <><path d="M46 8 C44 32 28 48 24 60 C20 74 32 80 40 76 C44 84 58 84 62 76 C70 80 80 72 74 60 C68 48 58 36 58 8" fill={SKIN} /><path d="M38 70 h.1 M60 70 h.1" strokeWidth="8" /></>,
  Mouth: <><path d="M6 44 C18 26 36 18 48 28 C60 18 78 26 90 44 C78 72 62 80 48 80 C34 80 18 72 6 44 Z" fill={CORAL} /><path d="M18 45 C34 38 62 38 78 45 C70 62 58 66 48 66 C38 66 26 62 18 45 Z" fill="#7B2B2C" /><path d="M22 44 C36 39 60 39 74 44 C70 51 26 51 22 44 Z" fill="#fff" /></>,
  'Hand / Hands': 'hand',
  'Arm / Arms': <><path d="M16 88 V58 C16 46 24 38 34 34 L52 18 C48 8 60 4 66 12 C74 14 72 24 66 28 L56 40 C70 34 88 46 86 66 C84 82 68 88 52 88 Z" fill={SKIN} /><path d="M56 40 C50 46 46 50 44 58 M52 18 L62 26" fill="none" /></>,
  'Foot / Feet / Leg': <><path d="M32 6 H60 V44 C62 56 88 58 90 74 C91 84 84 88 76 88 H36 C24 88 26 72 30 58 Z" fill={SKIN} /><path d="M88 72 C84 70 80 72 79 76 M78 65 C75 65 72 68 71 71 M69 61 C66 62 64 64 63 67" fill="none" /></>,
  'Neck / Nape': <><path d="M6 90 C8 74 24 70 36 68 V40 H60 V68 C72 70 88 74 90 90 Z" fill={SKIN} /><path d="M24 26 C24 4 72 4 72 26 C72 40 62 48 48 48 C34 48 24 40 24 26 Z" fill={SKIN} /><path d="M24 26 C22 2 74 2 72 26 C62 14 34 14 24 26 Z" fill={HAIR} /><path d="M37 54 H59 V66 H37 Z" fill={CORAL} stroke="none" /><path d="M36 48 V68 M60 48 V68" fill="none" /><path d="M42 36 Q48 41 54 36" fill="none" /></>,
  'Stomach / Belly': <><path d="M20 8 C26 24 26 34 20 46 C16 58 18 66 22 74 H74 C78 66 80 58 76 46 C70 34 70 24 76 8 Z" fill={SKIN} /><path d="M20 70 H76 L80 90 H52 L48 82 L44 90 H16 Z" fill={TEAL} /><circle cx="48" cy="52" r="17" fill="none" stroke={CORAL} strokeWidth="4" strokeDasharray="7 6" /><path d="M48 49 V55" fill="none" strokeWidth="5" /></>,
  Heart: <path d={HEART} fill={CORAL} />, 'I love': <path d={HEART} fill={CORAL} />, 'I love you': <path d={HEART} fill={CORAL} />,

  'Food / Nourishment': (
    <>
      <circle cx="48" cy="50" r="30" fill={PAPER} />
      <path d="M28 50 C28 34 48 30 50 50 Z" fill="#fff" /><path d="M54 36 C68 36 70 48 62 54 C54 52 52 44 54 36 Z" fill={LEAF} /><path d="M32 60 C40 52 56 54 64 62 C56 72 40 72 32 60 Z" fill={LEG} />
      <path d="M8 16 V32 a5 5 0 0 0 10 0 V16 M13 16 V84 M84 84 V14 C76 20 74 38 78 50 H84" fill="none" strokeWidth="4" />
    </>
  ),
  'Rice (cooked)': 'rice',
  Meat: <><path d="M14 46 C14 22 44 12 66 20 C88 28 90 56 76 70 C62 84 44 74 34 78 C20 82 14 62 14 46 Z" fill={CORAL} /><path d="M22 46 C24 30 46 22 62 28 C78 34 78 52 68 62 C58 70 44 64 34 68 C26 70 22 58 22 46 Z" fill="#E98A7E" strokeWidth="2" /><circle cx="44" cy="44" r="8" fill={PAPER} /></>,
  'Chicken / Poultry': <><path d="M54 54 L74 74 C82 70 90 78 84 84 C86 92 76 94 74 88 C68 90 66 82 68 80 L48 60 Z" fill={PAPER} /><path d="M12 38 C8 18 32 4 50 14 C66 24 68 46 58 58 C48 68 18 62 12 38 Z" fill="#C67A36" /><path d="M24 30 C28 22 36 20 42 22" fill="none" stroke="#F0C08A" strokeWidth="4" /></>,
  'Soup / Broth / Stew': <><path d="M8 46 H88 C88 70 72 84 48 84 C24 84 8 70 8 46 Z" fill={TEAL} /><ellipse cx="48" cy="46" rx="40" ry="11" fill={LEG} /><path d="M30 45 h.1 M52 49 h.1 M64 43 h.1" strokeWidth="8" stroke={LEAF} /><path d="M34 26 c-5 -5 5 -8 0 -14 M50 26 c-5 -5 5 -8 0 -14 M66 26 c-5 -5 5 -8 0 -14" fill="none" /></>,
  Vegetables: 'vegetables', Water: 'water', Coffee: 'coffee',
  'I drink': <><path d="M24 24 H72 L66 88 H30 Z" fill="#F0F9F9" /><path d="M27 44 H69 L66 88 H30 Z" fill={SEA} /><path d="M50 60 L60 8 H76" fill="none" stroke={CORAL} strokeWidth="6" /></>,
  'Coconut / Coconut palm': <><path d="M48 14 C72 14 86 32 86 52 C86 74 68 86 48 86 C28 86 10 74 10 52 C10 32 24 14 48 14 Z" fill="#7A4A2B" /><ellipse cx="48" cy="48" rx="28" ry="24" fill="#fff" /><ellipse cx="48" cy="50" rx="19" ry="15" fill="#E8F4F2" /><path d="M20 72 L26 78 M34 80 L36 84 M74 74 L70 79" fill="none" /></>,
  'Citrus-cured meat dish': <><path d="M8 50 H88 C88 72 72 84 48 84 C24 84 8 72 8 50 Z" fill="#88D5D6" /><path d="M16 50 C18 36 32 38 36 34 C44 26 54 32 58 36 C70 32 80 40 80 50 Z" fill="#fff" /><path d="M30 44 h.1 M48 40 h.1 M64 45 h.1" stroke={CORAL} strokeWidth="6" /><path d="M40 45 h.1 M56 46 h.1" stroke={LEAF} strokeWidth="6" /><path d="M62 30 A17 17 0 0 1 90 18 Z" fill={GOLD} /></>,
  'Hot sauce / Condiment': <><path d="M10 58 H86 C86 76 70 86 48 86 C26 86 10 76 10 58 Z" fill={PAPER} /><ellipse cx="48" cy="58" rx="38" ry="10" fill="#7A3B1E" /><path d="M34 57 h.1 M50 60 h.1 M64 56 h.1" stroke={CORAL} strokeWidth="6" /><path d="M24 38 C36 40 52 32 60 14 C70 18 72 24 68 28 C56 42 40 46 24 38 Z" fill={CORAL} /><path d="M64 20 C68 14 72 12 76 6" fill="none" stroke={LEAF} strokeWidth="5" /></>,

  'I say / I tell / I speak': 'speech',

  'House / Home': 'house',
  School: <><path d="M48 14 V4 H62 V12 H48" fill={CORAL} /><path d="M28 34 L48 16 L68 34 V84 H28 Z" fill={GOLD} /><rect x="6" y="46" width="22" height="38" fill={PAPER} /><rect x="68" y="46" width="22" height="38" fill={PAPER} /><path d="M41 84 V62 H55 V84" fill={TEAL} /><circle cx="48" cy="42" r="7" fill="#fff" /><path d="M48 38 V42 H51" fill="none" strokeWidth="2" /><path d="M13 56 H21 V66 H13 Z M75 56 H83 V66 H75 Z" fill={SEA} /></>,
  'Store / Shop': <><rect x="14" y="38" width="68" height="46" fill={PAPER} /><path d="M12 14 H84 L90 36 a8.4 8.4 0 0 1 -16.8 0 a8.4 8.4 0 0 1 -16.8 0 a8.4 8.4 0 0 1 -16.8 0 a8.4 8.4 0 0 1 -16.8 0 a8.4 8.4 0 0 1 -16.8 0 Z" fill={CORAL} /><path d="M29 14 L23 36 M42 14 L40 36 M54 14 L56 36 M67 14 L73 36" fill="none" /><rect x="22" y="54" width="26" height="18" fill={SEA} /><path d="M58 84 V54 H74 V84" fill={TEAL} /></>,
  Church: <><path d="M48 4 V22 M41 11 H55" fill="none" strokeWidth="4" /><path d="M30 42 L48 22 L66 42 V84 H30 Z" fill="#fff" /><path d="M8 58 L30 48 V84 H8 Z M88 58 L66 48 V84 H88 Z" fill={PAPER} /><path d="M40 84 V68 a8 8 0 0 1 16 0 V84 Z" fill={WOOD} /><circle cx="48" cy="48" r="6" fill={SEA} /></>,
  Hospital: <><rect x="14" y="18" width="68" height="66" rx="3" fill="#fff" /><path d="M42 28 H54 V36 H62 V48 H54 V56 H42 V48 H34 V36 H42 Z" fill={CORAL} /><path d="M40 84 V68 H56 V84" fill={TEAL} /><path d="M22 66 H32 V74 H22 Z M64 66 H74 V74 H64 Z" fill={SEA} /></>,
  'Road / Street': <><rect x="6" y="10" width="84" height="76" rx="12" fill={LEAF} /><path d="M40 10 H56 L78 86 H18 Z" fill="#6E6660" /><path d="M48 16 V26 M48 36 V48 M48 60 V76" fill="none" stroke={GOLD} strokeWidth="5" /></>,
  'Ocean / Sea': <><path d="M6 40 q7 -9 14 0 t14 0 t14 0 t14 0 t14 0 t14 0 V88 H6 Z" fill={TEAL} />{WAVES}<circle cx="70" cy="18" r="11" fill={GOLD} /></>,

  Sun: <><circle cx="48" cy="48" r="21" fill={GOLD} /><path d="M48 7 V16 M48 80 V89 M7 48 H16 M80 48 H89 M19 19 L25 25 M71 71 L77 77 M77 19 L71 25 M25 71 L19 77" fill="none" strokeWidth="5" /></>,
  Rain: <>{CLOUD}<path d="M26 62 L22 72 M42 62 L38 72 M58 62 L54 72 M74 62 L70 72 M34 78 L31 87 M50 78 L47 87 M66 78 L63 87" fill="none" stroke={TEAL} strokeWidth="5" /></>,
  Wind: <path d="M6 36 H56 C70 36 70 16 56 16 C50 16 46 20 46 25 M6 52 H76 C92 52 90 74 76 74 C70 74 66 70 66 65 M6 68 H42 C54 68 52 86 42 86 C38 86 35 83 34 80" fill="none" stroke={TEAL} strokeWidth="6" />,
  'Typhoon / Storm': <><path d="M84 12 C66 6 14 6 12 44 C12 74 40 82 54 80 C46 84 30 88 12 84 C40 98 86 88 86 50 C86 24 62 14 46 18 C56 12 70 10 84 12 Z" fill={TEAL} /><circle cx="49" cy="49" r="13" fill={PAPER} /></>,
  Star: <path d="M48 7 L60 34 L90 37 L67 57 L74 87 L48 71 L22 87 L29 57 L6 37 L36 34 Z" fill={GOLD} />,
  Moon: <path d="M58 8 C30 6 10 26 12 50 C14 76 38 92 62 86 C74 83 82 76 87 67 C62 74 38 58 40 34 C41 23 48 14 58 8 Z" fill={GOLD} />,
  Tree: <><path d="M41 56 H55 V90 H41 Z" fill={WOOD} /><path d="M48 6 C64 6 70 16 68 22 C84 24 86 44 74 50 C72 62 54 64 48 58 C42 64 24 62 22 50 C10 44 12 24 28 22 C26 16 32 6 48 6 Z" fill={LEAF} /></>,
  Flower: <>{[0, 72, 144, 216, 288].map(turn => <path key={turn} d="M48 46 C30 34 32 8 48 8 C64 8 66 34 48 46 Z" transform={`rotate(${turn} 48 48)`} fill={CORAL} />)}<path d="M48 48 L62 28" stroke={GOLD} strokeWidth="4" /><circle cx="48" cy="48" r="7" fill={GOLD} /></>,

  Table: <><path d="M16 44 V86 M80 44 V86" fill="none" strokeWidth="7" /><rect x="5" y="32" width="86" height="13" rx="4" fill={WOOD} /></>,
  Chair: <><path d="M28 60 V90 M68 60 V90" fill="none" strokeWidth="6" /><rect x="26" y="6" width="44" height="38" rx="6" fill={TEAL} /><path d="M30 44 V56 M66 44 V56" fill="none" strokeWidth="5" /><rect x="20" y="54" width="56" height="12" rx="5" fill={WOOD} /></>,
  Bed: <><path d="M8 22 V84 M88 48 V84" fill="none" strokeWidth="6" /><rect x="8" y="54" width="80" height="20" rx="4" fill={TEAL} /><path d="M14 54 V46 a6 6 0 0 1 6 -6 H34 a6 6 0 0 1 6 6 V54 Z" fill="#fff" /><path d="M40 54 C46 42 80 42 88 54 Z" fill={SEA} /></>,
  Window: <><path d="M10 14 H86 V80 H10 Z" fill={WOOD} /><path d="M18 22 H45 V72 H18 Z M51 22 H78 V72 H51 Z" fill={SEA} /><path d="M18 47 H45 M51 47 H78" fill="none" /><rect x="5" y="78" width="86" height="9" rx="3" fill={PAPER} /></>,
  Door: <><rect x="22" y="6" width="52" height="84" rx="4" fill={WOOD} /><path d="M31 16 H65 V42 H31 Z M31 50 H65 V80 H31 Z" fill="#C48D59" /><circle cx="66" cy="48" r="4" fill={GOLD} /></>,
  Roof: <><path d="M20 52 H76 V86 H20 Z" fill={PAPER} strokeDasharray="4 5" /><path d="M48 12 L92 54 H4 Z" fill={CORAL} /><path d="M26 42 H70 M38 30 H58" fill="none" /></>,
  'Box / Chest': <><path d="M10 38 H86 V84 H10 Z" fill="#C48D59" /><path d="M10 38 L22 18 H74 L86 38 Z" fill={WOOD} /><path d="M40 38 H56 V54 H40 Z" fill={GOLD} /></>,

  'Right (direction)': arrow(0), 'Left (direction)': arrow(180), 'Up / Above': arrow(-90), 'Down / Below': arrow(90),
  Car: <><path d="M6 66 V52 C6 46 12 44 20 43 L30 26 C32 22 36 20 40 20 H60 C64 20 68 22 70 26 L78 43 C86 44 90 48 90 54 V66 Z" fill={CORAL} /><path d="M29 42 L36 29 H45 V42 Z M51 42 V29 H60 L68 42 Z" fill={SEA} /><circle cx="27" cy="68" r="10" fill={INK} /><circle cx="69" cy="68" r="10" fill={INK} /><circle cx="27" cy="68" r="3" fill={PAPER} stroke="none" /><circle cx="69" cy="68" r="3" fill={PAPER} stroke="none" /></>,
  'Boat / Ship': <>{WAVES}<path d="M46 8 V52" fill="none" strokeWidth="4" /><path d="M50 10 C70 20 78 34 78 46 H50 Z" fill={PAPER} /><path d="M42 18 C30 28 24 36 22 46 H42 Z" fill={CORAL} /><path d="M8 52 H88 L78 72 H20 Z" fill={WOOD} /></>,

  Money: <><rect x="6" y="26" width="84" height="46" rx="6" fill="#7DB36F" /><circle cx="48" cy="49" r="13" fill={PAPER} /><path d="M53 43 C48 39 42 42 44 46 C46 50 54 48 53 53 C52 57 46 57 43 54 M48 38 V60" fill="none" strokeWidth="2.5" /><path d="M16 36 h.1 M80 62 h.1" strokeWidth="6" /></>,
};

/** A real sample of the color a card is about. */
const swatch = (color: string) => <rect x="10" y="10" width="76" height="76" rx="20" fill={color} />;

/** Every guided color card's meaning is one of these, and so are many of the dictionary's. */
const colorOf = (card: Pictured) => (card.colors ? colorSample(card.back) : undefined);

interface Pictured { front: string; back: string; /** From a deck about colors, where "orange" is never the fruit. */ colors?: boolean }

const own = <T,>(record: Record<string, T>, key: string): T | undefined => (Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined);

/** What a meaning says, without its notes: "A dessert" and "Dessert" are one, and so are "Goodbye" and "Bye / Goodbye". */
const meant = (english: string) => {
  const words = english.toLowerCase().replace(/\(.*?\)/g, '').split('/').map(word => word.trim().replace(/^an? |[.?!]+$|s$/g, ''));
  // "Good evening/night" says "good night" too.
  const [first, last] = words[0].split(' ');
  return last && words.length === 2 && !words[1].includes(' ') ? [...words, `${first} ${words[1]}`] : words;
};
const BY_MEANING = new Map(Object.keys(MEANINGS).flatMap(key => meant(key).map(word => [word, key] as const)));

/** The card of the same lesson that an English answer is about. */
const cardOf = (answer: string, deck: Pictured[]) => deck.find(card => card.back === answer) ?? deck.find(card => meant(card.back)[0] === meant(answer)[0])
  ?? deck.find(card => meant(card.back).some(word => meant(answer).includes(word)));

/** A drawing for one English answer. */
export function meaningArt(answer: string, deck: Pictured[], colors: boolean, className?: string): ReactNode {
  if (/^([1-9]|10)$/.test(answer)) return <Sticker className={className}>{dots(Number(answer))}</Sticker>;
  const card = cardOf(answer, deck);
  return (card && cardArt({ ...card, colors }, className))
    ?? cardArt({ front: '', back: colors ? answer : meant(answer).map(word => BY_MEANING.get(word)).find(Boolean) ?? answer, colors }, className);
}

/** A drawing for every answer, or none: one answer without its picture would stand out. And no drawing twice. */
export function answerArt(answers: string[], deck: Pictured[], colors: boolean, className?: string): ReactNode[] | null {
  const cards = answers.flatMap(answer => cardOf(answer, deck) ?? []);
  const drawn = answers.map(answer => meaningArt(answer, deck, colors, className));
  return drawn.every(Boolean) && new Set(cards).size === cards.length ? drawn : null;
}

/** The picture on a card, or null for a word nobody could draw. */
export function cardArt(card: Pictured, className?: string): ReactNode {
  const color = colorOf(card);
  const drawing = color ? swatch(color) : own(PHRASES, card.front) ?? own(MEANINGS, card.back);
  if (!drawing) return null;
  return typeof drawing === 'string' ? <Spot name={drawing as SpotName} className={className} /> : <Sticker className={className}>{drawing}</Sticker>;
}
