import { INK, SKIN, CORAL, CORAL_DEEP, CREAM, TEAL_DEEP, YELLOW, LEAF, LEAF_DEEP, WOOD, PETAL } from './colors';

/* Things more than one drawn scene has in it. Flat shapes, no outlines. */

export function Hibiscus({ x, y, scale = 1, fill = CORAL }: { x: number; y: number; scale?: number; fill?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {[0, 72, 144, 216, 288].map(angle => <path key={angle} d={PETAL} fill={fill} transform={`rotate(${angle})`} />)}
      <circle r="3.4" fill={CORAL_DEEP} />
      <path d="M0 0 L 11 -13" stroke={YELLOW} strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}

export type Hair = 'short' | 'kid' | 'pigtails' | 'long' | 'bun';

export function Head({ x, y, r = 20, skin = SKIN, hair, hairColor = INK, asleep = false, tilt = 0 }: {
  x: number; y: number; r?: number; skin?: string; hair: Hair; hairColor?: string; asleep?: boolean; tilt?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${r / 20})`}>
      {hair === 'long' && <path d="M-22 -2 C-24 -30 24 -30 22 -2 C23 12 25 24 20 32 L-20 32 C-25 24 -23 12 -22 -2 Z" fill={hairColor} />}
      {hair === 'pigtails' && <><ellipse cx="-24" cy="4" rx="8" ry="11" fill={hairColor} /><ellipse cx="24" cy="4" rx="8" ry="11" fill={hairColor} /></>}
      {hair === 'bun' && <circle cx="0" cy="-23" r="8.5" fill={hairColor} />}
      <circle cx="-19" cy="2" r="4.5" fill={skin} /><circle cx="19" cy="2" r="4.5" fill={skin} />
      <path d="M-19 -2 C-19 -26 19 -26 19 -2 C19 13 9 20 0 20 C-9 20 -19 13 -19 -2 Z" fill={skin} />
      <path d={hair === 'long' || hair === 'bun'
        ? 'M-20.5 0 C-22 -28 22 -28 20.5 0 C16 -5 9 -13 2 -14 C-5 -11 -15 -7 -20.5 0 Z'
        : 'M-20 -1 C-22 -27 22 -27 20 -1 C18 -7 14 -10 8 -10 C2 -8 -6 -9 -12 -11 C-16 -9 -18 -6 -20 -1 Z'} fill={hairColor} />
      {hair === 'kid' && <path d="M-3 -19 C-4 -25 1 -27 4 -26 C2 -24 4 -21 5 -19 Z" fill={hairColor} />}
      {asleep ? (
        <path d="M-10.5 3 Q-7.5 6 -4.5 3 M4.5 3 Q7.5 6 10.5 3" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      ) : (
        <><circle cx="-7.5" cy="2.5" r="2" fill={INK} /><circle cx="7.5" cy="2.5" r="2" fill={INK} /></>
      )}
      <circle cx="-11.5" cy="8" r="3.2" fill={CORAL} opacity=".35" /><circle cx="11.5" cy="8" r="3.2" fill={CORAL} opacity=".35" />
      <path d={asleep ? 'M-3 10.5 Q0 12.5 3 10.5' : 'M-5 9 Q0 14.5 5 9'} fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
    </g>
  );
}

export function Steam({ x, y }: { x: number; y: number }) {
  return <path className="day-steam" d={`M${x} ${y} q-5 -6 0 -12 q5 -6 0 -12 M${x + 11} ${y} q-5 -6 0 -11 q5 -5 0 -10`} fill="none" stroke={CREAM} strokeWidth="2.6" strokeLinecap="round" opacity=".85" />;
}

export function PalmTree({ x, y, base, scale = 1, nuts = false, dark = false }: { x: number; y: number; base: [number, number]; scale?: number; nuts?: boolean; dark?: boolean }) {
  const [bx, by] = base;
  const w = 7 * scale;
  const fronds = [-176, -146, -112, -72, -38, -8, 18, 162];
  return (
    <g>
      <path d={`M${bx - w} ${by} Q${bx + 2} ${(by + y) / 2} ${x - w * .5} ${y} L${x + w * .5} ${y} Q${bx + w * 2 + 3} ${(by + y) / 2} ${bx + w} ${by} Z`} fill={dark ? TEAL_DEEP : WOOD} />
      <g transform={`translate(${x} ${y}) scale(${scale})`}>
        {fronds.map((angle, index) => (
          <path key={angle} d={Math.abs(angle) > 90 ? 'M0 -3 Q30 18 60 -8 Q34 34 0 4 Z' : 'M0 -4 Q34 -34 60 8 Q30 -18 0 3 Z'} transform={`rotate(${angle})`} fill={dark ? TEAL_DEEP : index % 2 ? LEAF : LEAF_DEEP} />
        ))}
        {nuts && <><circle cx="-8" cy="9" r="8" fill="#7A5236" /><circle cx="8" cy="10" r="8" fill="#8F6242" /><circle cx="0" cy="17" r="8" fill="#6F4A30" /></>}
      </g>
    </g>
  );
}
