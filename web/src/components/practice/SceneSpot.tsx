import type { ReactNode } from 'react';
import { Sticker } from '../SpotArt';

const CORAL = '#D84639';
const GOLD = '#F5C443';
const TEAL = '#5DAFB0';
const SEA = '#88D5D6';
const PAPER = '#FFF8F0';
const LEAF = '#5F9A57';
const WOOD = '#C48D59';
const PETAL = 'M0 0 C -8.5 -2.5 -12.5 -10.5 -8.5 -15.5 C -6.5 -18 -3.5 -17 -2 -18.6 C -0.6 -20 1.8 -19.6 3.2 -18.2 C 5 -16.6 8.4 -17.4 9.6 -14.2 C 11.6 -9 7.6 -2.6 0 0 Z';

const mango = (x: number, y: number, turn: number) => <g transform={`translate(${x} ${y}) rotate(${turn})`}><path d="M-11 2 C-12 -9 0 -14 8 -8 C15 -2 10 11 0 11 C-7 11 -11 8 -11 2 Z" fill={GOLD} /><path d="M5 -9 q2 -5 7 -5" fill="none" /></g>;
const slipper = (x: number, turn: number) => <g transform={`translate(${x} 82) rotate(${turn})`}><path d="M-6 -11 C-6 -17 6 -17 6 -11 C6 -5 4 -2 5 4 C5 10 -5 10 -5 4 C-4 -2 -6 -5 -6 -11 Z" fill={CORAL} strokeWidth="2.5" /><path d="M-5.5 -4 L0 -11 L5.5 -4" fill="none" strokeWidth="2.5" /></g>;

/** Where each talk takes place: things and places, never people. */
const SCENES: Record<string, ReactNode> = {
  'meeting-someone': (
    <>
      <path d="M18 8 H64 a11 11 0 0 1 11 11 V42 a11 11 0 0 1 -11 11 H36 L22 65 V53 H18 a11 11 0 0 1 -11 -11 V19 a11 11 0 0 1 11 -11 Z" fill={PAPER} />
      <g transform="translate(41 32) scale(.92)">
        {[0, 72, 144, 216, 288].map(turn => <path key={turn} d={PETAL} transform={`rotate(${turn})`} fill={CORAL} strokeWidth="2.5" />)}
        <path d="M0 0 L9 -10" fill="none" stroke={GOLD} strokeWidth="4" />
      </g>
      <path d="M50 60 H80 a9 9 0 0 1 9 9 V74 a9 9 0 0 1 -9 9 H78 V92 L66 83 H50 a9 9 0 0 1 -9 -9 V69 a9 9 0 0 1 9 -9 Z" fill={SEA} />
      <path d="M54 71.5 h.1 M65 71.5 h.1 M76 71.5 h.1" fill="none" strokeWidth="5.5" />
    </>
  ),
  'ordering-food': (
    <>
      <ellipse cx="52" cy="62" rx="37" ry="23" fill={PAPER} />
      <ellipse cx="52" cy="60" rx="27" ry="14.5" fill={SEA} />
      <path d="M31 57 C31 42 41 34 49 36 C58 37 63 47 62 59 C54 66 38 65 31 57 Z" fill="#E2703A" />
      <path d="M40 47 l4 -2 M50 44 l4 1 M41 56 l4 1 M52 54 l4 -2" fill="none" stroke="#9C3B1C" strokeWidth="2.5" />
      <path d="M61 58 C60 49 69 43 77 48 C84 53 80 64 71 65 C66 65 62 63 61 58 Z" fill={WOOD} />
      <path d="M78 50 L86 42 M84 38 a3.5 3.5 0 1 0 5 5" fill="none" />
      <path d="M12 14 V30 a6 6 0 0 0 12 0 V14 M18 14 V80" fill="none" strokeWidth="4" />
      <path d="M44 26 c-4 -4 4 -7 0 -12 M58 26 c-4 -4 4 -7 0 -12" fill="none" />
    </>
  ),
  'market-shopping': (
    <>
      <path d="M8 34 L18 10 H78 L88 34 Z" fill={PAPER} />
      <path d="M28 10 L22 34 H38 L41 10 Z M55 10 L58 34 H74 L68 10 Z" fill={CORAL} />
      <path d="M8 34 a8 8 0 0 0 16 0 a8 8 0 0 0 16 0 a8 8 0 0 0 16 0 a8 8 0 0 0 16 0 a8 8 0 0 0 16 0 Z" fill={PAPER} />
      <path d="M14 43 V88 M82 43 V88" fill="none" strokeWidth="4" />
      {mango(30, 60, -12)}{mango(47, 57, 18)}
      <path d="M57 64 C55 51 63 46 68 46 C73 46 81 51 79 64 Z" fill="#E2873A" /><path d="M64 62 C63 55 66 53 68 53 C70 53 73 55 72 62 Z" fill="#3A2A1D" stroke="none" />
      <path d="M12 65 H84 V86 H12 Z" fill={WOOD} /><path d="M12 75.5 H84" fill="none" strokeWidth="2.5" />
    </>
  ),
  'visiting-family': (
    <>
      <path d="M12 40 H84 V74 H12 Z" fill={PAPER} />
      <path d="M4 42 L20 14 H76 L92 42 Z" fill={TEAL} />
      <path d="M14 28 H82" fill="none" strokeWidth="2.5" />
      <rect x="38" y="46" width="20" height="28" fill={WOOD} /><path d="M53 61 h.1" fill="none" strokeWidth="4.5" />
      <rect x="18" y="48" width="13" height="13" fill={GOLD} /><rect x="65" y="48" width="13" height="13" fill={GOLD} />
      <path d="M24.5 48 V61 M71.5 48 V61" fill="none" strokeWidth="2.5" />
      <path d="M8 74 H88 V92 H8 Z" fill="#E6D3B8" />
      {slipper(40, -6)}{slipper(56, 6)}
    </>
  ),
  'asking-directions': (
    <>
      <path d="M44 8 H52 V90 H44 Z" fill={WOOD} />
      <path d="M24 16 H74 L88 27 L74 38 H24 Z" fill={GOLD} />
      <path d="M72 44 H22 L8 55 L22 66 H72 Z" fill={SEA} />
      <path d="M34 27 H62 M55 20.5 L62 27 L55 33.5 M62 55 H34 M41 48.5 L34 55 L41 61.5" fill="none" strokeWidth="4" />
      <path d="M22 90 C24 78 34 76 39 84 C43 73 58 74 58 84 C65 77 74 82 74 90 Z" fill={LEAF} />
    </>
  ),
  'fiesta-conversation': (
    <>
      <path d="M12 38 V90 M84 38 V90" fill="none" strokeWidth="4" />
      <path d="M48 8 C40 22 24 30 6 32 V42 H90 V32 C72 30 56 22 48 8 Z" fill={CORAL} />
      <path d="M48 8 C46 24 38 34 34 42 H62 C58 34 50 24 48 8 Z" fill={PAPER} />
      <path d="M20 68 H76 V90 H20 Z" fill={GOLD} /><path d="M20 77 q7 6 14 0 q7 6 14 0 q7 6 14 0 q7 6 14 0" fill="none" strokeWidth="2.5" />
      <path d="M26 56 H46 V68 H26 Z" fill={TEAL} /><path d="M23 56 H49 M36 56 V51" fill="none" />
      <path d="M52 62 H74 C74 68 70 68 63 68 C56 68 52 68 52 62 Z" fill={PAPER} /><path d="M54 62 C54 54 72 54 72 62 Z" fill="#E2703A" />
    </>
  ),
  'phone-call': (
    <>
      <rect x="16" y="12" width="42" height="76" rx="8" fill="#4A8E8F" transform="rotate(-8 37 50)" />
      <rect x="21" y="21" width="32" height="54" rx="3" fill={PAPER} transform="rotate(-8 37 50)" />
      <path d="M28 41 c2 13 9 20 21 22 l3 -7 l-8 -5 l-4 3 c-3 -2 -5 -5 -6 -9 l4 -3 l-3 -8 Z" fill={LEAF} />
      <path d="M66 34 a16 16 0 0 1 4 22 M75 26 a28 28 0 0 1 6 38" fill="none" stroke={CORAL} strokeWidth="6" />
    </>
  ),
};

export function SceneSpot({ id, className }: { id: string; className?: string }) {
  return <Sticker className={className}>{SCENES[id]}</Sticker>;
}
