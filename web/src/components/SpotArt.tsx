import type { ReactNode } from 'react';

/*
 * One drawn set: 96-unit square, brown 3-unit outline, flat fills from the
 * hibiscus / teal / cream palette. Each picture is a die-cut sticker, so the
 * same drawing sits on paper, on the fridge, on a colored sky and on a dark page.
 */
const INK = '#3A2A1D';
const CORAL = '#D84639';
const GOLD = '#F5C443';
const LEAF = '#5F9A57';

const DRAWINGS = {
  hand: (
    <>
      <g transform="rotate(10 48 52)">
        <path d="M28 54 V28 a5.5 5.5 0 0 1 11 0 V17 a5.5 5.5 0 0 1 11 0 V19 a5.5 5.5 0 0 1 11 0 V30 a5.5 5.5 0 0 1 11 0 V62 C72 78 62 88 50 88 C41 88 35 83 30 76 L16 59 a5.6 5.6 0 0 1 8.6 -7.2 Z" fill="#B57B52" />
        <path d="M39 28 V46 M50 20 V45 M61 28 V47" fill="none" />
      </g>
      <path d="M12 34 C10 28 11 22 15 17 M84 24 C88 28 90 34 89 40" fill="none" />
    </>
  ),
  rice: (
    <>
      <path d="M21 48 C18 36 28 29 36 32 C39 21 57 20 61 30 C71 27 79 38 75 48 Z" fill="#fff" />
      <path d="M34 41 l5 -2 M47 32 l5 1 M58 41 l5 -2 M45 42 l4 2" fill="none" stroke="#C9A883" />
      <path d="M18 54 H12 a5 5 0 0 0 0 10 H18 M78 54 H84 a5 5 0 0 1 0 10 H78" fill="none" />
      <path d="M18 50 H78 V70 C78 78 72 83 64 83 H32 C24 83 18 78 18 70 Z" fill="#5DAFB0" />
      <rect x="14" y="46" width="68" height="9" rx="4.5" fill="#88D5D6" />
      <path d="M38 17 c-4 -4 4 -7 0 -11 M56 17 c-4 -4 4 -7 0 -11" fill="none" />
    </>
  ),
  vegetables: (
    <>
      <path d="M30 54 C12 54 5 36 13 22 C30 22 40 38 30 54 Z" fill={LEAF} />
      <path d="M50 54 C68 54 76 36 68 22 C51 22 41 38 50 54 Z" fill={LEAF} />
      <path d="M40 48 C24 42 24 16 40 7 C56 16 56 42 40 48 Z" fill="#7DB36F" />
      <path d="M24 46 C28 60 24 80 40 87 C56 80 52 60 56 46 C50 50 44 44 40 40 C36 44 30 50 24 46 Z" fill="#FFF8F0" />
      <path d="M40 18 V74 M33 58 C33 66 34 72 37 78 M47 58 C47 66 46 72 43 78" fill="none" />
      <path d="M78 52 C76 44 80 40 86 38 M76 52 C72 46 72 42 74 38" fill="none" stroke={LEAF} strokeWidth="5" />
      <path d="M70 54 C78 48 88 54 86 63 C82 74 68 86 56 90 C56 78 62 62 70 54 Z" fill="#EE9A3C" />
      <path d="M72 62 l6 4 M66 72 l5 4" fill="none" />
    </>
  ),
  water: (
    <>
      <path d="M40 20 H56 V26 C65 30 69 36 69 44 V80 C69 86 65 89 60 89 H36 C31 89 27 86 27 80 V44 C27 36 31 30 40 26 Z" fill="#F0F9F9" />
      <path d="M27 48 C35 43 43 52 52 47 C58 44 64 46 69 48 V80 C69 86 65 89 60 89 H36 C31 89 27 86 27 80 Z" fill="#88D5D6" />
      <path d="M48 56 C54 64 57 68 57 72 a9 9 0 0 1 -18 0 C39 68 42 64 48 56 Z" fill="#fff" />
      <rect x="37" y="7" width="22" height="14" rx="4" fill="#3D7273" />
    </>
  ),
  shirt: (
    <>
      <path d="M34 13 C38 23 58 23 62 13 L82 23 L91 45 L77 51 L73 44 V85 H23 V44 L19 51 L5 45 L14 23 Z" fill={CORAL} />
      <path d="M31 15 C36 30 60 30 65 15 M23 77 H73" fill="none" />
      <path d="M58 44 c5 -6 11 1 5 5 c6 4 0 11 -5 5 c-5 6 -11 -1 -5 -5 c-6 -4 0 -11 5 -5 Z" fill="#FFF8F0" stroke="none" />
      <circle cx="58" cy="49" r="2.4" fill={GOLD} stroke="none" />
    </>
  ),
  envelope: (
    <>
      <rect x="9" y="25" width="78" height="54" rx="5" fill="#B8E6E6" />
      <path d="M12 76 L38 52 M84 76 L58 52" fill="none" />
      <path d="M11 28 L43 55 C46 57.500 50 57.500 53 55 L85 28" fill="#F0F9F9" />
      <path d="M48 70 C31 57 33 42 41.500 42 C46 42 48 46 48 48 C48 46 50 42 54.500 42 C63 42 65 57 48 70 Z" fill={CORAL} />
    </>
  ),
  fish: (
    <>
      <path d="M40 30 C46 20 56 20 62 24 L58 38 Z" fill="#3D7273" />
      <path d="M7 50 C20 27 50 27 66 45 L88 30 C84 44 84 56 88 70 L66 55 C50 74 20 73 7 50 Z" fill="#5DAFB0" />
      <path d="M32 35 C38 44 38 56 32 65" fill="none" />
      <path d="M46 38 C50 46 50 54 46 62 M56 42 C58 47 58 53 56 58" fill="none" stroke={GOLD} strokeWidth="5" />
      <circle cx="21" cy="46" r="2.600" fill={INK} stroke="none" />
    </>
  ),
  coffee: (
    <>
      <path d="M66 44 H73 a11 11 0 0 1 0 22 H66" fill="none" strokeWidth="6" />
      <path d="M18 38 H68 V70 C68 79 62 84 54 84 H32 C24 84 18 79 18 70 Z" fill="#FEFDFB" />
      <path d="M18 56 H68 V66 H18 Z" fill="#5DAFB0" />
      <ellipse cx="43" cy="38" rx="25" ry="8" fill="#76593E" />
      <path d="M36 23 c-4 -4 4 -7 0 -11 M50 23 c-4 -4 4 -7 0 -11" fill="none" />
    </>
  ),
  numbers: (
    <>
      <circle cx="26" cy="66" r="17" fill={GOLD} /><circle cx="70" cy="66" r="17" fill={GOLD} /><circle cx="48" cy="30" r="17" fill={GOLD} />
      <path d="M44 24 L49 20 V40 M20 60 a6 6 0 0 1 12 0 C32 66 20 69 20 75 H33 M65 58 h10 l-6 7 a5.500 5.500 0 1 1 -4 9" fill="none" strokeWidth="4" />
    </>
  ),
  colors: (
    <>
      <circle cx="33" cy="60" r="23" fill="#5DAFB0" /><circle cx="63" cy="60" r="23" fill={GOLD} /><circle cx="48" cy="33" r="23" fill={CORAL} />
    </>
  ),
  family: (
    <>
      <path d="M8 88 C8 64 16 56 30 56 C44 56 50 64 50 88 Z" fill="#5DAFB0" /><path d="M46 88 C46 64 54 58 68 58 C82 58 89 66 89 88 Z" fill={CORAL} />
      <circle cx="30" cy="36" r="17" fill="#B57B52" /><path d="M13 36 C11 14 49 14 47 36 C42 27 34 25 26 25 C20 27 16 30 13 36 Z" fill={INK} />
      <path d="M50 46 C46 18 90 18 86 46 L86 60 H50 Z" fill={INK} /><circle cx="68" cy="42" r="15" fill="#C98F63" /><path d="M52 40 C54 30 62 28 68 27 C76 28 82 32 84 40" fill={INK} />
      <path d="M31 88 C31 74 37 70 48 70 C59 70 64 74 64 88 Z" fill={GOLD} /><circle cx="48" cy="60" r="11.500" fill="#C98F63" /><path d="M37 58 C38 44 58 44 59 58 C54 53 44 52 37 58 Z" fill={INK} />
    </>
  ),
  speech: (
    <>
      <path d="M10 14 H64 a8 8 0 0 1 8 8 V46 a8 8 0 0 1 -8 8 H36 L22 68 V54 H18 a8 8 0 0 1 -8 -8 V22 a8 8 0 0 1 8 -8 Z" fill="#88D5D6" />
      <path d="M50 44 H80 a8 8 0 0 1 8 8 V70 a8 8 0 0 1 -8 8 H76 V90 L62 78 H50 a8 8 0 0 1 -8 -8 V52 a8 8 0 0 1 8 -8 Z" fill="#FFF8F0" />
      <path d="M22 28 H58 M22 38 H40" fill="none" /><path d="M54 57 H77 M54 66 H68" fill="none" stroke={CORAL} />
    </>
  ),
  questions: (
    <>
      <path d="M48 8 a38 36 0 1 1 -18 67 L12 84 L18 66 A38 36 0 0 1 48 8 Z" fill={GOLD} />
      <path d="M36 34 C36 20 60 20 60 35 C60 45 48 44 48 55" fill="none" strokeWidth="7" /><circle cx="48" cy="66" r="4.500" fill={INK} stroke="none" />
    </>
  ),
  body: (
    <>
      <path d="M24 34 C24 12 68 12 72 38 C74 54 70 78 50 82 C32 84 24 64 24 34 Z" fill="#C98F63" />
      <path d="M22 42 C16 14 44 8 56 12 C74 14 78 30 74 44 C68 38 64 30 52 28 C40 28 30 30 22 42 Z" fill={INK} />
      <path d="M22 46 a7 8 0 1 0 4 14" fill="#C98F63" /><circle cx="40" cy="48" r="3" fill={INK} stroke="none" /><circle cx="60" cy="48" r="3" fill={INK} stroke="none" />
      <path d="M50 50 V58 H46 M40 67 Q50 75 60 66" fill="none" />
    </>
  ),
  calendar: (
    <>
      <rect x="12" y="18" width="72" height="68" rx="8" fill="#FFF8F0" /><path d="M12 38 V26 a8 8 0 0 1 8 -8 H76 a8 8 0 0 1 8 8 V38 Z" fill={CORAL} />
      <path d="M30 10 V26 M66 10 V26" fill="none" strokeWidth="5" />
      <path d="M26 50 h.1 M41 50 h.1 M56 50 h.1 M71 50 h.1 M26 62 h.1 M41 62 h.1 M71 62 h.1 M26 74 h.1 M41 74 h.1" fill="none" strokeWidth="7" /><circle cx="56" cy="62" r="8" fill={GOLD} />
    </>
  ),
  seasons: (
    <>
      <path d="M48 8 A40 40 0 0 0 48 88 Z" fill={GOLD} /><path d="M48 8 A40 40 0 0 1 48 88 Z" fill="#35597A" />
      <circle cx="32" cy="42" r="10" fill={CORAL} /><path d="M32 24 v-3 M15 42 h-1 M19 29 l-2 -2 M19 55 l-2 2 M32 60 v3" fill="none" />
      <path d="M64 28 C58 40 64 52 74 54 C64 62 52 50 56 38 C58 33 61 30 64 28 Z" fill="#FFF8F0" /><path d="M66 70 h.1 M77 36 h.1" fill="none" stroke="#FFF8F0" strokeWidth="5" />
    </>
  ),
  run: (
    <>
      <path d="M46 34 L30 52 L44 62 L38 86 M44 62 L62 60 L74 78 M46 38 L62 48 L76 40 M44 38 L24 38 L18 52" fill="none" strokeWidth="11" stroke={INK} />
      <path d="M46 34 L30 52 L44 62 L38 86 M44 62 L62 60 L74 78 M46 38 L62 48 L76 40 M44 38 L24 38 L18 52" fill="none" strokeWidth="6" stroke="#B57B52" />
      <path d="M50 28 L32 50 L46 60 L58 42 Z" fill={CORAL} /><circle cx="58" cy="17" r="10" fill="#B57B52" /><path d="M49 14 C52 4 68 6 68 16 C62 12 56 12 49 14 Z" fill={INK} />
      <path d="M8 66 H20 M4 78 H22" fill="none" />
    </>
  ),
  sizes: (
    <>
      <path d="M8 86 C2 60 12 26 34 26 C56 26 66 60 60 86 Z" fill="#5DAFB0" /><path d="M66 86 C62 74 66 60 76 60 C86 60 92 74 88 86 Z" fill={GOLD} />
      <circle cx="27" cy="50" r="3" fill={INK} stroke="none" /><circle cx="43" cy="50" r="3" fill={INK} stroke="none" /><path d="M28 60 Q35 67 42 60" fill="none" />
      <circle cx="73" cy="71" r="2.200" fill={INK} stroke="none" /><circle cx="81" cy="71" r="2.200" fill={INK} stroke="none" /><path d="M74 77 q3 3 6 0" fill="none" />
    </>
  ),
  pencil: (
    <>
      <rect x="10" y="12" width="60" height="74" rx="5" fill="#FFF8F0" /><path d="M20 28 H58 M20 42 H58 M20 56 H42" fill="none" stroke="#88D5D6" strokeWidth="4" />
      <path d="M44 76 L48 60 L76 26 a8 8 0 0 1 12 10 L60 70 Z" fill={GOLD} /><path d="M44 76 L48 60 L60 70 Z" fill="#F5E6D3" /><path d="M70 33 L82 43" fill="none" />
    </>
  ),
  house: (
    <>
      <rect x="16" y="40" width="64" height="46" fill="#FFF8F0" /><path d="M6 44 L20 18 H76 L90 44 Z" fill={CORAL} />
      <path d="M40 86 V58 H56 V86 Z" fill="#5DAFB0" /><rect x="22" y="54" width="12" height="13" fill="#88D5D6" /><rect x="62" y="54" width="12" height="13" fill="#88D5D6" />
      <path d="M31 19 L25 43 M48 19 V43 M65 19 L71 43" fill="none" />
    </>
  ),
  weather: (
    <>
      <circle cx="62" cy="34" r="18" fill={GOLD} /><path d="M62 6 V9 M90 34 H93 M82 14 L84 12 M82 54 L85 57 M42 14 L39 11" fill="none" />
      <path d="M24 74 a16 16 0 0 1 2 -32 a20 20 0 0 1 38 4 a14 14 0 0 1 4 28 Z" fill="#F0F9F9" /><path d="M30 82 l-4 8 M46 82 l-4 8 M62 82 l-4 8" fill="none" stroke="#4A8E8F" strokeWidth="4" />
    </>
  ),
  household: (
    <>
      <path d="M16 46 V24 a8 8 0 0 1 8 -8 H60 a8 8 0 0 1 8 8 V54 H16 Z" fill="#88D5D6" /><path d="M8 44 a8 8 0 0 1 16 0 V54 H60 V44 a8 8 0 0 1 16 0 V74 H8 Z" fill="#5DAFB0" /><path d="M16 74 V84 M68 74 V84" fill="none" strokeWidth="5" />
      <path d="M82 40 h10 M87 40 V84 M80 84 H94" fill="none" /><path d="M79 22 H93 L97 40 H75 Z" fill={GOLD} />
    </>
  ),
  directions: (
    <>
      <path d="M44 8 H52 V90 H44 Z" fill="#8F6242" /><path d="M22 16 H74 L88 28 L74 40 H22 Z" fill="#88D5D6" /><path d="M74 48 H24 L10 60 L24 72 H74 Z" fill={GOLD} />
      <path d="M36 28 H66 M58 21 L66 28 L58 35 M62 60 H32 M40 53 L32 60 L40 67" fill="none" />
    </>
  ),
  shopping: (
    <>
      <path d="M32 34 V26 a14 14 0 0 1 28 0 V34" fill="none" strokeWidth="4" /><path d="M16 32 H76 L82 86 H10 Z" fill={CORAL} />
      <path d="M46 72 C34 62 36 50 42 50 C45 50 46 53 46 54 C46 53 47 50 50 50 C56 50 58 62 46 72 Z" fill="#FFF8F0" />
      <circle cx="78" cy="74" r="14" fill={GOLD} /><circle cx="78" cy="74" r="7" fill="none" />
    </>
  ),
  work: (
    <>
      <path d="M34 30 V22 a6 6 0 0 1 6 -6 H56 a6 6 0 0 1 6 6 V30" fill="none" strokeWidth="5" /><rect x="8" y="30" width="80" height="52" rx="8" fill="#C98F63" />
      <path d="M8 50 C28 62 68 62 88 50" fill="none" /><rect x="42" y="50" width="12" height="13" rx="3" fill={GOLD} />
    </>
  ),
  celebration: (
    <>
      <path d="M4 14 Q26 42 48 28 T92 18" fill="none" />
      {[[20, 27], [48, 28], [74, 20]].map(([x, y]) => <path key={x} d={`M${x} ${y + 2} a7 8 0 1 0 .1 0`} fill={GOLD} />)}
      <path d="M16 66 H80 C80 80 66 90 48 90 C30 90 16 80 16 66 Z" fill="#5DAFB0" /><path d="M24 66 C24 52 34 46 40 52 C44 42 58 42 60 52 C68 48 74 56 72 66 Z" fill="#FFF8F0" />
      <path d="M44 58 l5 2 M56 60 l4 -2 M34 60 l4 1" fill="none" stroke={CORAL} strokeWidth="4" />
    </>
  ),
  cards: (
    <>
      <g transform="rotate(-12 40 50)"><rect x="14" y="16" width="46" height="62" rx="7" fill="#5DAFB0" /></g>
      <g transform="rotate(8 58 52)"><rect x="34" y="18" width="48" height="64" rx="7" fill="#FFF8F0" /><path d="M44 36 H72" fill="none" strokeWidth="5" /><path d="M50 62 H66" fill="none" stroke={CORAL} strokeWidth="4" /></g>
    </>
  ),
  quiz: (
    <>
      <rect x="16" y="14" width="62" height="74" rx="7" fill="#FFF8F0" /><rect x="34" y="7" width="26" height="14" rx="5" fill={GOLD} />
      <path d="M26 38 l5 5 l9 -10 M26 60 l5 5 l9 -10" fill="none" stroke="#3D7273" strokeWidth="5" /><path d="M50 40 H68 M50 62 H68" fill="none" strokeWidth="4" />
    </>
  ),
  games: (
    <>
      <g transform="rotate(-10 36 56)"><rect x="10" y="32" width="50" height="50" rx="10" fill={CORAL} /><path d="M23 45 h.1 M35 57 h.1 M47 69 h.1" fill="none" stroke="#FFF8F0" strokeWidth="9" /></g>
      <path d="M70 8 L75 21 L89 22 L78 31 L82 45 L70 37 L58 45 L62 31 L51 22 L65 21 Z" fill={GOLD} />
    </>
  ),
  stories: (
    <>
      <path d="M48 26 C36 16 20 14 8 18 V78 C20 74 36 76 48 86 C60 76 76 74 88 78 V18 C76 14 60 16 48 26 Z" fill="#FFF8F0" /><path d="M48 26 V86" fill="none" />
      <path d="M18 34 C26 33 32 35 38 38 M18 48 C26 47 32 49 38 52 M18 62 C26 61 32 63 38 66" fill="none" stroke="#88D5D6" strokeWidth="4" />
      <path d="M60 62 C58 50 66 44 78 46 C80 58 72 64 60 62 Z" fill="#7DB36F" /><path d="M58 68 L70 54" fill="none" />
    </>
  ),
  dictionary: (
    <>
      <path d="M18 14 H72 a6 6 0 0 1 6 6 V88 H22 a8 8 0 0 1 -8 -8 V18 a4 4 0 0 1 4 -4 Z" fill="#5DAFB0" /><path d="M78 72 H22 a8 8 0 0 0 0 16 H78 Z" fill="#FFF8F0" />
      <circle cx="46" cy="42" r="13" fill="#FFF8F0" /><path d="M56 52 L66 62" fill="none" strokeWidth="6" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type SpotName = keyof typeof DRAWINGS;

/** Decorative: the word, link or button beside a picture always carries its name. */
export function Sticker({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="-4 -4 104 104" className={`spot ${className}`} aria-hidden="true" focusable="false" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <g className="spot-cut">{children}</g>
      <g>{children}</g>
    </svg>
  );
}

export function Spot({ name, className }: { name: SpotName; className?: string }) {
  return <Sticker className={className}>{DRAWINGS[name]}</Sticker>;
}

/** Lesson topics, by topic id. */
const TOPIC_SPOTS: Record<string, SpotName> = {
  greetings: 'hand', numbers: 'numbers', colors: 'colors', family: 'family', food: 'rice', animals: 'fish', phrases: 'speech',
  questions: 'questions', 'body-parts': 'body', days: 'calendar', months: 'seasons', verbs: 'run', adjectives: 'sizes', sentences: 'pencil',
  places: 'house', weather: 'weather', household: 'household', directions: 'directions', shopping: 'shopping', 'daily-life': 'work', culture: 'celebration',
};
/** Dictionary topics that go by another name than the lesson's. */
const CATEGORY_SPOTS: Record<string, SpotName> = { body: 'body', nature: 'weather', time: 'calendar' };

export const topicSpot = (id: string): SpotName => TOPIC_SPOTS[id] ?? CATEGORY_SPOTS[id] ?? 'dictionary';

/** The dictionary's own topics. */
export const DICTIONARY_SPOTS: Record<string, SpotName> = {
  greetings: 'hand', family: 'family', numbers: 'numbers', colors: 'colors', food: 'rice', animals: 'fish',
  body: 'body', nature: 'weather', places: 'directions', time: 'calendar', verbs: 'run', phrases: 'speech',
};

/** The dictionary topic closest to a guided quiz's, by the quiz's id. Quizzes not here have none. */
const QUIZ_DICTIONARY: Record<string, string> = {
  greetings: 'greetings', family: 'family', numbers: 'numbers', colors: 'colors', food: 'food', animals: 'animals', verbs: 'verbs', places: 'places',
  'common-phrases': 'phrases', 'body-parts': 'body', weather: 'nature', days: 'time', months: 'time',
};
export const dictionaryQuizFor = (quizId: string): string | undefined => QUIZ_DICTIONARY[quizId];

/** The drawing for a quiz, guided or from the dictionary (`dict-…`). */
export const quizSpot = (quizId: string): SpotName => quizId.startsWith('dict-') ? DICTIONARY_SPOTS[quizId.slice(5)] ?? 'dictionary'
  : quizId === 'common-phrases' ? 'speech' : topicSpot(quizId);
