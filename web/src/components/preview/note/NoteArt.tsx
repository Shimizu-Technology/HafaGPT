import type { ReactNode } from 'react';
import type { PictureId } from './noteContent';

/*
 * One drawn set: 96-unit square, brown 3-unit outline, flat fills from the
 * hibiscus / teal / cream palette. Each picture is a die-cut sticker, so the
 * same drawing sits on paper, on the fridge and on a dark wall.
 */
const INK = '#3A2A1D';
const CORAL = '#D84639';
const GOLD = '#F5C443';
const LEAF = '#5F9A57';

const DRAWINGS: Record<PictureId, ReactNode> = {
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
};

/** Decorative: the word or button beside a picture always carries its name. */
export function Sticker({ picture, className = '' }: { picture: PictureId; className?: string }) {
  return (
    <svg viewBox="-4 -4 104 104" className={`nk-sticker ${className}`} aria-hidden="true" focusable="false" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <g className="nk-die-cut">{DRAWINGS[picture]}</g>
      <g>{DRAWINGS[picture]}</g>
    </svg>
  );
}

export function Pencil({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 96" className={className} aria-hidden="true" focusable="false" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 86 C26 80 34 90 48 84 C58 80 66 86 76 84" fill="none" stroke={CORAL} />
      <g transform="translate(18 78) rotate(-48)">
        <path d="M0 0 L18 -9 H70 V9 H18 Z" fill={GOLD} />
        <path d="M0 0 L18 -9 V9 Z" fill="#F5E6D3" />
        <path d="M0 0 L7 -3.500 V3.500 Z" fill={INK} />
        <path d="M18 0 H70" fill="none" />
        <path d="M70 -9 H77 V9 H70 Z" fill="#88D5D6" />
        <path d="M77 -9 H82 a7 9 0 0 1 0 18 H77 Z" fill={CORAL} />
      </g>
    </svg>
  );
}

const BAG_SIZE = { viewBox: '0 0 360 250', 'aria-hidden': true, focusable: 'false' } as const;

/** The woven bag in two layers, so what is packed sits inside it. */
export function BagBack() {
  return (
    <svg {...BAG_SIZE} className="nk-bag-layer">
      <path d="M108 96 C108 4 252 4 252 96" fill="none" stroke={INK} strokeWidth="17" />
      <path d="M108 96 C108 4 252 4 252 96" fill="none" stroke="#C9A883" strokeWidth="11" />
      <ellipse cx="180" cy="98" rx="142" ry="24" fill="#6F5540" stroke={INK} strokeWidth="4" />
    </svg>
  );
}

export function BagFront() {
  return (
    <svg {...BAG_SIZE} className="nk-bag-layer">
      <defs>
        <pattern id="nk-weave" width="28" height="28" patternUnits="userSpaceOnUse">
          <rect width="28" height="28" fill="#E8C27A" />
          <rect width="14" height="14" fill="#DDAF5C" />
          <rect x="14" y="14" width="14" height="14" fill="#DDAF5C" />
          <path d="M0 0 H28 M0 14 H28 M0 0 V28 M14 0 V28" stroke="#B18E68" strokeWidth="1.500" />
        </pattern>
      </defs>
      <path d="M38 98 C62 130 298 130 322 98 L304 224 C302 238 292 246 278 246 H82 C68 246 58 238 56 224 Z" fill="url(#nk-weave)" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M38 98 C62 130 298 130 322 98 L319 118 C290 146 70 146 41 118 Z" fill={CORAL} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
    </svg>
  );
}
