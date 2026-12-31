import { Spot } from '../../SpotArt';
import type { PictureId } from './noteContent';

const INK = '#3A2A1D';
const CORAL = '#D84639';
const GOLD = '#F5C443';

/** The note's pictures come from the site's one drawn set. */
export function Sticker({ picture, className }: { picture: PictureId; className?: string }) {
  return <Spot name={picture} className={className} />;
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
