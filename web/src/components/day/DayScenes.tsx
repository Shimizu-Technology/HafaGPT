import type { ReactNode } from 'react';
import { CLOSE_UP, DAY_STARS, type MomentId, type SceneId } from '../../data/day';

/* One village street, drawn four times. Flat shapes, no outlines, one palette.
   Everything sits in a 400 x 330 frame with the horizon at 205 and the ground at
   262, so the four scenes join into one picture. The people are invented. */

const INK = '#2A1F1A';
const SKIN = '#C08257';
const SKIN_LIGHT = '#CF9468';
const CORAL = '#D8574A';
const CORAL_DEEP = '#96302E';
const CREAM = '#FFF8F0';
const SAND = '#F5E6D3';
const TEAL = '#5DAFB0';
const TEAL_MID = '#4A8E8F';
const TEAL_DEEP = '#304E4F';
const YELLOW = '#F5C443';
const LEAF = '#5F9A6B';
const LEAF_DEEP = '#3F7A5A';
const WOOD = '#8F6242';

/** Same five petals as BrandMark. */
const PETAL = 'M0 0 C -8.5 -2.5 -12.5 -10.5 -8.5 -15.5 C -6.5 -18 -3.5 -17 -2 -18.6 C -0.6 -20 1.8 -19.6 3.2 -18.2 C 5 -16.6 8.4 -17.4 9.6 -14.2 C 11.6 -9 7.6 -2.6 0 0 Z';

function Hibiscus({ x, y, scale = 1, fill = CORAL }: { x: number; y: number; scale?: number; fill?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {[0, 72, 144, 216, 288].map(angle => <path key={angle} d={PETAL} fill={fill} transform={`rotate(${angle})`} />)}
      <circle r="3.4" fill={CORAL_DEEP} />
      <path d="M0 0 L 11 -13" stroke={YELLOW} strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}

type Hair = 'short' | 'kid' | 'pigtails' | 'long' | 'bun';

function Head({ x, y, r = 20, skin = SKIN, hair, hairColor = INK, asleep = false, tilt = 0 }: {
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

/** Named group so a tap can move just that thing. */
function Obj({ name, children }: { name: string; children: ReactNode }) {
  return <g data-obj={name} className="day-obj">{children}</g>;
}

function Steam({ x, y }: { x: number; y: number }) {
  return <path className="day-steam" d={`M${x} ${y} q-5 -6 0 -12 q5 -6 0 -12 M${x + 11} ${y} q-5 -6 0 -11 q5 -5 0 -10`} fill="none" stroke={CREAM} strokeWidth="2.6" strokeLinecap="round" opacity=".85" />;
}

function PalmTree({ x, y, base, scale = 1, nuts = false, dark = false }: { x: number; y: number; base: [number, number]; scale?: number; nuts?: boolean; dark?: boolean }) {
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

function MorningArt() {
  return (
    <>
      {/* The kitchen: a concrete house with its front wall taken away. */}
      <rect x="30" y="50" width="340" height="216" fill="#FBE9CF" />
      <rect x="30" y="50" width="340" height="34" fill="#F3D9B6" opacity=".6" />
      <rect x="18" y="38" width="364" height="16" rx="3" fill={CREAM} /><rect x="18" y="50" width="364" height="5" fill="#D9BFA0" />
      <rect x="30" y="54" width="9" height="212" fill={CREAM} /><rect x="361" y="54" width="9" height="212" fill={CREAM} />
      <rect x="30" y="252" width="340" height="16" fill={TEAL_MID} />
      {[62, 106, 150, 194, 238, 282, 326].map(x => <rect key={x} x={x} y="252" width="22" height="16" fill={TEAL} opacity=".55" />)}
      {/* First light over the reef. */}
      <rect x="54" y="72" width="136" height="84" rx="3" fill={CREAM} />
      <rect x="60" y="78" width="124" height="72" fill="#F9C3A4" />
      <rect x="60" y="78" width="124" height="26" fill="#F5A598" opacity=".55" />
      <circle cx="94" cy="130" r="17" fill={YELLOW} />
      <rect x="60" y="130" width="124" height="20" fill={TEAL} />
      <path d="M80 136 h28 M86 142 h16" stroke={YELLOW} strokeWidth="2.4" strokeLinecap="round" />
      <rect x="119" y="78" width="5" height="72" fill={CREAM} />
      {/* Half past six. */}
      <circle cx="222" cy="98" r="17" fill={CORAL_DEEP} /><circle cx="222" cy="98" r="13" fill={CREAM} />
      <path d="M222 98 V107 M222 98 L225.5 104" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      <rect x="306" y="112" width="50" height="6" rx="2" fill={WOOD} />
      <path d="M314 112 v-14 h14 v14 Z" fill={TEAL_MID} /><rect x="312" y="94" width="18" height="5" rx="2" fill={TEAL_DEEP} />
      <path d="M338 112 v-10 h13 v10 Z" fill={CORAL} /><path d="M344 102 q-9 -5 -8 -14 q8 2 8 14 q1 -12 9 -13 q0 10 -9 13" fill={LEAF_DEEP} />
      {/* Grown-up */}
      <Head x={286} y={124} r={21} hair="long" />
      <path d="M252 206 C250 168 260 152 286 150 C312 152 322 168 320 206 Z" fill={CORAL} />
      <path d="M277 144 h18 v8 q-9 8 -18 0 Z" fill={SKIN} />
      {/* Child */}
      <path d="M124 208 C124 188 134 178 151 177 C168 178 178 188 178 208 Z" fill={TEAL_MID} />
      <Head x={151} y={158} r={21} skin={SKIN_LIGHT} hair="kid" />
      {/* Table */}
      <path d="M70 224 h12 l-3 42 h-10 Z M318 224 h12 l1 42 h-10 Z" fill="#6F4A30" />
      <path d="M58 200 H342 L354 218 H46 Z" fill="#B9835A" /><rect x="46" y="218" width="308" height="8" rx="2" fill={WOOD} />
      <Obj name="mango">
        <path d="M61 203 C58 189 72 178 88 179 C104 180 114 189 113 199 C113 207 104 212 92 212 C84 212 80 209 74 210 C66 212 62 209 61 203 Z" fill="#F2B23E" />
        <path d="M88 179 C104 180 114 189 113 199 C113 207 104 212 92 212 C101 203 101 189 88 179 Z" fill="#DF6A45" />
        <path d="M61 203 C60 193 66 186 73 182 C70 191 70 201 74 210 C66 212 62 209 61 203 Z" fill="#9DB653" />
        <path d="M94 180 q1 -5 5 -7" stroke="#6F4A30" strokeWidth="2.6" strokeLinecap="round" fill="none" /><path d="M98 174 q-12 -10 -27 -3 q13 8 27 3" fill={LEAF_DEEP} />
        <path d="M80 186 q7 -2 11 2" stroke="#FBDD8C" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      </Obj>
      <Obj name="egg">
        <ellipse cx="151" cy="210" rx="30" ry="8.5" fill={TEAL_DEEP} opacity=".25" />
        <ellipse cx="151" cy="207" rx="30" ry="8.5" fill={CREAM} /><ellipse cx="151" cy="206" rx="24" ry="6" fill="#E8D4BC" />
        <path d="M130 204 C128 197 140 198 145 195 C152 191 160 196 166 197 C174 199 175 206 166 208 C156 211 134 211 130 204 Z" fill="#FFFFFF" />
        <path d="M142 201 a9 7 0 0 1 18 0 q-1 4 -9 4 q-8 0 -9 -4 Z" fill={YELLOW} /><ellipse cx="147.5" cy="198" rx="2.5" ry="1.4" fill="#FFF8D8" />
      </Obj>
      <Obj name="water">
        <path d="M201 174 h24 l-3 38 h-18 Z" fill="#EAF7F7" /><path d="M202 184 h22 l-2.3 26 h-17.4 Z" fill="#6BC3C4" /><ellipse cx="213" cy="184" rx="11" ry="2.6" fill="#B8E6E6" />
        <path d="M206 190 l1 14" stroke="#EAF7F7" strokeWidth="2.2" strokeLinecap="round" />
      </Obj>
      <Obj name="coffee">
        <Steam x={280} y={182} />
        <path d="M302 192 q13 -1 11 9 q-2 8 -13 7" fill="none" stroke={TEAL_DEEP} strokeWidth="5" />
        <path d="M269 187 h34 v17 q0 10 -10 10 h-14 q-10 0 -10 -10 Z" fill={TEAL_DEEP} /><ellipse cx="286" cy="187" rx="17" ry="4.5" fill={TEAL} /><ellipse cx="286" cy="187.5" rx="13.5" ry="3" fill="#4A2C1C" />
      </Obj>
    </>
  );
}

function SchoolArt() {
  return (
    <>
      {/* A painted concrete bus stop. */}
      <rect x="132" y="104" width="136" height="164" fill="#88D5D6" />
      <path d="M132 214 q34 -20 68 0 t68 0 v54 h-136 Z" fill={TEAL} />
      <Hibiscus x={156} y={150} scale={1.15} fill={CREAM} /><Hibiscus x={244} y={142} scale={1.5} />
      <rect x="120" y="90" width="160" height="16" rx="3" fill={CREAM} /><rect x="120" y="102" width="160" height="5" fill="#D9BFA0" />
      <rect x="132" y="106" width="10" height="162" fill={CREAM} /><rect x="258" y="106" width="10" height="162" fill={CREAM} />
      <rect x="142" y="238" width="116" height="8" fill={CREAM} /><rect x="154" y="246" width="8" height="22" fill="#D9BFA0" /><rect x="238" y="246" width="8" height="22" fill="#D9BFA0" />
      {/* The bus */}
      <rect x="300" y="160" width="98" height="104" rx="11" fill={YELLOW} /><path d="M304 208 h-14 q-10 0 -10 12 v44 h28 Z" fill={YELLOW} />
      <rect x="280" y="238" width="118" height="6" fill={INK} /><rect x="277" y="254" width="121" height="9" rx="3" fill={INK} />
      <path d="M306 174 h17 v28 h-19 Z" fill="#D9F1F1" /><rect x="329" y="174" width="28" height="28" rx="3" fill="#D9F1F1" /><rect x="363" y="174" width="28" height="28" rx="3" fill="#D9F1F1" />
      <clipPath id="day-bus-windows"><rect x="329" y="174" width="28" height="28" /><rect x="363" y="174" width="28" height="28" /></clipPath>
      <g clipPath="url(#day-bus-windows)"><Head x={343} y={194} r={10} hair="pigtails" skin={SKIN_LIGHT} /><Head x={377} y={195} r={10} hair="kid" /></g>
      <circle cx="286" cy="230" r="5" fill={CREAM} />
      {[314, 374].map(x => <g key={x}><circle cx={x} cy="264" r="14" fill={INK} /><circle cx={x} cy="264" r="6" fill="#B89B85" /></g>)}
      <Obj name="palm"><PalmTree x={70} y={126} base={[54, 272]} scale={.95} nuts /></Obj>
      {/* Father and child, hand in hand */}
      <path d="M163 224 h32 l-1 60 h-13 l-2 -40 l-3 40 h-13 Z" fill="#584436" /><path d="M160 288 q0 -7 10 -7 h7 v7 Z M181 288 v-7 h7 q9 0 9 7 Z" fill={INK} />
      <Obj name="father">
        <path d="M157 236 C153 196 158 178 178 175 C198 178 203 196 199 236 Z" fill={CREAM} />
        <path d="M156 206 h45 v10 h-46 Z" fill={CORAL} />
        <path d="M170 168 h16 v8 q-8 7 -16 0 Z" fill="#AC7148" />
        <path d="M161 186 q-11 14 -8 40" fill="none" stroke="#AC7148" strokeWidth="9" strokeLinecap="round" />
        <Head x={178} y={152} r={20} hair="short" skin="#AC7148" />
      </Obj>
      {/* The note, sticking out of the backpack. */}
      <path d="M259 199 l17 4 l-4 22 l-16 -3 Z" fill="#FFFFFF" /><path d="M262 205 l10 2.4 M261 210 l10 2.4" stroke={TEAL_MID} strokeWidth="1.6" strokeLinecap="round" />
      <path d="M256 214 q15 0 14 18 v14 q-6 7 -16 4 Z" fill={CORAL} />
      <path d="M229 254 h30 l3 14 h-36 Z" fill={TEAL_DEEP} /><path d="M233 266 h8 v18 h-8 Z M247 266 h8 v18 h-8 Z" fill={SKIN_LIGHT} />
      <path d="M229 289 q0 -7 8 -7 h5 v7 Z M246 289 v-7 h5 q8 0 8 7 Z" fill={INK} />
      <path d="M229 258 C227 232 233 224 244 223 C255 224 261 232 259 258 Z" fill="#FFFFFF" /><path d="M253 226 q7 12 3 30" fill="none" stroke={CORAL} strokeWidth="4.5" />
      <Head x={244} y={206} r={19} hair="pigtails" skin={SKIN_LIGHT} />
      <Obj name="hand">
        <path d="M195 186 Q207 206 208 228" fill="none" stroke="#AC7148" strokeWidth="9" strokeLinecap="round" />
        <path d="M232 234 Q222 240 212 234" fill="none" stroke={SKIN_LIGHT} strokeWidth="8" strokeLinecap="round" />
        <circle cx="209" cy="232" r="8" fill="#AC7148" /><path d="M205 236 q5 5 10 0" stroke={SKIN_LIGHT} strokeWidth="5" strokeLinecap="round" fill="none" />
      </Obj>
      <Obj name="chicken">
        <path d="M82 258 C68 256 66 236 76 230 C76 238 80 242 86 246 Z" fill={TEAL_DEEP} /><path d="M84 254 C74 248 74 234 82 228 C82 238 86 242 92 246 Z" fill={LEAF_DEEP} />
        <path d="M78 256 C80 246 94 248 102 244 C106 236 108 232 113 231 C121 231 122 240 119 247 C117 264 106 272 96 272 C86 272 78 266 78 256 Z" fill="#B4602F" />
        <path d="M107 238 C110 230 122 231 121 241 C120 250 113 254 106 252 Z" fill="#D98B3E" />
        <path d="M108 232 q-1 -7 4 -5 q1 -6 5 -2 q5 -2 3 6 Z" fill={CORAL} /><path d="M121 238 l8 3 l-8 3 Z" fill={YELLOW} /><path d="M118 244 q5 5 1 8 q-4 -2 -1 -8" fill={CORAL} /><circle cx="116" cy="238" r="1.7" fill={INK} />
        <path d="M86 257 q10 8 18 -2" fill="none" stroke="#7F3F1C" strokeWidth="2.6" strokeLinecap="round" /><path d="M93 271 v9 m-5 1 h9 M102 270 v9 m-4 1 h9" stroke="#C98A2A" strokeWidth="2.6" strokeLinecap="round" />
      </Obj>
    </>
  );
}

function DinnerArt() {
  const bulbs = [[66, 100], [104, 111], [144, 114], [184, 107], [216, 102], [254, 108], [294, 106], [332, 92]];
  return (
    <>
      <circle cx="248" cy="196" r="30" fill="#F9D27A" />
      <rect x="0" y="205" width="400" height="34" className="day-sea" />
      <path d="M226 212 h44 M234 219 h28 M240 226 h16" stroke="#F9D27A" strokeWidth="3" strokeLinecap="round" />
      <path d="M0 246 Q100 232 200 242 T400 238 V268 H0 Z" fill={LEAF_DEEP} opacity=".75" />
      {/* Tin roof on posts */}
      <path d="M38 82 h9 v188 h-9 Z M354 66 h9 v204 h-9 Z" fill="#6F4A30" />
      <path d="M14 72 L386 50 L388 64 L14 88 Z" fill={CORAL_DEEP} />
      {Array.from({ length: 15 }, (_, index) => { const x = 32 + index * 24; const y = 72 - (x - 14) * .059; return <path key={x} d={`M${x} ${y} v15`} stroke="#7B2B2C" strokeWidth="3" />; })}
      <path d="M42 90 Q130 134 200 100 Q280 124 358 80" fill="none" stroke={INK} strokeWidth="1.8" />
      {bulbs.map(([x, y]) => <g key={x}><circle className="day-glow" cx={x} cy={y + 4} r="10" fill="#FFE9A8" opacity=".35" /><circle cx={x} cy={y + 4} r="4.6" fill="#FFE08A" /></g>)}
      {/* Grandmother, child, uncle */}
      <path d="M66 216 C64 186 76 176 98 175 C120 176 132 186 130 216 Z" fill={TEAL_MID} />
      <Hibiscus x={84} y={198} scale={.45} fill={SAND} /><Hibiscus x={112} y={204} scale={.45} fill={SAND} />
      <Head x={98} y={153} r={21} hair="bun" hairColor="#CFC6BE" />
      <path d="M160 218 C160 198 168 190 184 189 C200 190 208 198 208 218 Z" fill={YELLOW} />
      <Head x={184} y={168} r={20} hair="pigtails" skin={SKIN_LIGHT} tilt={-4} />
      <path d="M276 216 C274 180 288 170 312 168 C336 170 350 180 348 216 Z" fill={CREAM} /><path d="M304 164 h16 v7 q-8 7 -16 0 Z" fill="#AC7148" />
      <Head x={312} y={146} r={21} hair="short" skin="#AC7148" />
      {/* Table */}
      <path d="M62 256 h10 v18 h-10 Z M328 256 h10 v18 h-10 Z" fill="#6F4A30" />
      <path d="M58 210 H342 L358 230 H42 Z" fill="#E77565" /><path d="M42 230 H358 V252 q-9.9 9 -19.75 0 t-19.75 0 t-19.75 0 t-19.75 0 t-19.75 0 t-19.75 0 t-19.75 0 t-19.75 0 t-19.75 0 t-19.75 0 t-19.75 0 t-19.75 0 t-19.75 0 t-19.75 0 t-19.75 0 t-19.75 0 Z" fill={CORAL} />
      <Obj name="rice">
        <path d="M58 206 C56 192 66 178 82 177 C98 178 108 192 106 206 Z" fill="#FFFFFF" />
        <path d="M68 197 l4 -2 M78 185 l4 1 M88 196 l4 -2 M77 200 l4 1 M96 201 l3 -1 M88 187 l3 2 M71 189 l3 -2" stroke="#C9B9A4" strokeWidth="2" strokeLinecap="round" />
        <path d="M55 204 h54 q-2 24 -18 26 h-18 q-16 -2 -18 -26 Z" fill="#88D5D6" /><path d="M56.5 211 h51" stroke={TEAL_DEEP} strokeWidth="3" />
      </Obj>
      <Obj name="fish">
        <ellipse cx="159" cy="225" rx="38" ry="9.5" fill={CREAM} /><ellipse cx="159" cy="223.5" rx="31" ry="6.5" fill={SAND} />
        <path d="M128 215 C136 202 160 200 174 213 L188 203 Q185 213 189 223 L174 216 C160 228 136 227 128 215 Z" fill="#7FA9B5" />
        <path d="M128 215 C136 226 160 228 174 216 C160 219 142 220 128 215 Z" fill="#D7E6E8" /><circle cx="137" cy="212.5" r="2.2" fill={INK} /><path d="M145 208 q4 6 0 12" stroke="#4E7886" strokeWidth="2.2" fill="none" /><path d="M153 207 l3 9 M161 207 l3 9" stroke="#4E7886" strokeWidth="2.2" strokeLinecap="round" />
      </Obj>
      <Obj name="vegetables">
        <path d="M214 210 C206 196 214 186 224 194 C224 182 238 180 240 192 C248 184 260 190 254 200 C262 202 260 210 256 212 Z" fill={LEAF} />
        <path d="M222 208 C218 198 226 194 230 200 C234 192 244 196 242 208 Z" fill={LEAF_DEEP} /><path d="M225 206 q3 -8 6 -12 M243 206 q2 -7 6 -10" stroke="#B9DDB0" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <circle cx="249" cy="205" r="7" fill={CORAL_DEEP} /><circle cx="216" cy="206" r="6" fill={YELLOW} />
        <path d="M209 208 h54 q-2 21 -18 22 h-18 q-16 -1 -18 -22 Z" fill={CREAM} /><path d="M211 215 h50" stroke={YELLOW} strokeWidth="3" />
      </Obj>
      <Obj name="soup">
        <Steam x={308} y={196} />
        <path d="M328 206 L343 184" stroke="#C9BBAE" strokeWidth="4.5" strokeLinecap="round" />
        <path d="M284 212 h-5 M345 212 h5" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        <path d="M285 204 h59 v17 q0 10 -12 10 h-35 q-12 0 -12 -10 Z" fill="#4A3A33" /><ellipse cx="314.5" cy="202" rx="30" ry="10" fill="#6B564B" /><ellipse cx="314.5" cy="202.5" rx="26" ry="7.8" fill="#E0913E" />
        <circle cx="302" cy="202" r="3.2" fill={LEAF} /><circle cx="313" cy="206" r="3.2" fill={CORAL_DEEP} /><circle cx="318" cy="199.5" r="2.8" fill={LEAF} /><circle cx="329" cy="203" r="3" fill={CORAL_DEEP} />
      </Obj>
    </>
  );
}

const STAR = 'M0 -14 L4 -4.8 L14 -4 L6.4 2.6 L8.8 12.4 L0 7 L-8.8 12.4 L-6.4 2.6 L-14 -4 L-4 -4.8 Z';

function BedtimeArt({ lit, lampOff }: { lit?: number[]; lampOff: boolean }) {
  return (
    <>
      <rect x="30" y="50" width="340" height="216" fill="#4F7486" />
      <rect x="18" y="38" width="364" height="16" rx="3" fill="#C9CBD0" /><rect x="18" y="50" width="364" height="5" fill="#8F97A1" />
      <rect x="30" y="54" width="9" height="212" fill="#B4BBC4" /><rect x="361" y="54" width="9" height="212" fill="#B4BBC4" />
      <rect x="30" y="256" width="340" height="12" fill="#6F5540" />
      <ellipse className="day-lamplight" cx="336" cy="196" rx="120" ry="92" fill="url(#day-lamp)" opacity={lampOff ? 0 : 1} />
      <rect x="66" y="66" width="268" height="78" rx="3" fill="#D5D3CF" /><rect x="72" y="72" width="256" height="66" fill="#122530" />
      <path d="M72 138 v-7 q40 -9 84 -3 t92 -1 t80 0 v11 Z" fill="#0B1820" />
      {/* Bed */}
      <rect x="50" y="172" width="12" height="94" rx="4" fill="#6F4A30" /><rect x="300" y="216" width="10" height="50" rx="4" fill="#6F4A30" />
      <rect x="58" y="234" width="246" height="20" rx="4" fill="#E8DED6" />
      <rect x="62" y="194" width="66" height="42" rx="13" fill={CREAM} />
      <Obj name="child"><Head x={105} y={196} r={20} hair="kid" skin={SKIN_LIGHT} asleep={lampOff} tilt={-6} /></Obj>
      <path d="M84 246 C82 224 96 215 124 215 C170 213 210 220 262 220 C292 220 306 226 306 250 L306 254 H84 Z" fill={CORAL} />
      <path d="M84 246 C82 224 96 215 124 215 L128 215 C112 220 104 230 106 254 H84 Z" fill={SAND} />
      <Hibiscus x={150} y={238} scale={.6} fill="#F5A598" /><Hibiscus x={196} y={240} scale={.6} fill="#F5A598" /><Hibiscus x={286} y={240} scale={.5} fill="#F5A598" />
      <Obj name="toyfish">
        <path d="M152 204 C160 189 182 189 190 203 L202 194 Q199 204 203 214 L190 207 C182 220 160 219 152 204 Z" fill={YELLOW} /><circle cx="162" cy="201" r="2.4" fill={INK} /><path d="M171 194 q5 10 0 20 M180 196 q4 8 0 16" stroke="#C98A2A" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      </Obj>
      <Obj name="mother">
        <path d="M232 254 C230 208 240 196 263 194 C286 196 294 208 292 254 Z" fill={TEAL} />
        <Head x={263} y={170} r={20} hair="long" />
        <path d="M232 230 C231 206 242 198 254 196 h18 C284 198 294 206 293 230 Z" fill={TEAL} /><path d="M254 187 h18 v9 q-9 8 -18 0 Z" fill={SKIN} />
        <path d="M242 208 Q226 222 216 226" fill="none" stroke={TEAL_MID} strokeWidth="11" strokeLinecap="round" /><circle cx="213" cy="227" r="6" fill={SKIN} />
      </Obj>
      {/* Nightstand */}
      <rect x="312" y="232" width="46" height="34" rx="3" fill="#6F4A30" /><rect x="318" y="240" width="34" height="10" rx="2" fill={WOOD} />
      <path d="M322 230 h12 M328 230 v-20" stroke="#C9A883" strokeWidth="4" strokeLinecap="round" /><path d="M320 190 h16 l6 20 h-28 Z" fill={lampOff ? '#7E8790' : '#FFE08A'} />
      <Obj name="nightwater"><path d="M340 211 h16 l-2 21 h-12 Z" fill="#EAF7F7" /><path d="M341 217 h14 l-1.5 14 h-11 Z" fill="#6BC3C4" /></Obj>
      <rect className="day-dark" x="39" y="55" width="322" height="211" fill="#0E1C26" opacity={lampOff ? .62 : 0} />
      {DAY_STARS.map(({ x, y }, index) => {
        const order = lit?.indexOf(index) ?? -1;
        const on = !lit || order >= 0;
        return (
          <g key={x} transform={`translate(${x} ${y})`} data-obj={`star${index}`} className="day-obj">
            {on && <circle r="21" fill="#FFE08A" opacity=".18" />}
            <path d={STAR} transform={lit ? 'scale(1.35)' : 'scale(.85)'} fill={on ? '#FFD75E' : '#2C4858'} stroke={on ? '#FFD75E' : '#7FA3B3'} strokeWidth={on ? 2 : 1.4} strokeLinejoin="round" />
            {order >= 0 && <text y="6" textAnchor="middle" fontSize="16" fontWeight="700" fill={INK}>{order + 1}</text>}
          </g>
        );
      })}
    </>
  );
}

/** What the picture shows, for anyone who can't see it. */
const SCENE_TEXT: Record<MomentId, string> = {
  morning: 'A child and a grown-up at a kitchen table with breakfast, the sun coming up in the window.',
  school: 'A father and child hand in hand at a painted bus stop, with a coconut palm, a chicken and a school bus.',
  dinner: 'A family at a table outside under a tin roof, with rice, fish, vegetables and soup, as the sun sets.',
  bedtime: 'A child in bed with a mother beside them, a lamp on, and five stars in the window.',
};

export function DayScene({ id, closeUp = false, lit, lampOff = false, className = '' }: {
  id: MomentId; closeUp?: boolean;
  /** Star indexes in the order they were tapped. Leave out to show the window as drawn. */
  lit?: number[];
  lampOff?: boolean; className?: string;
}) {
  return (
    <svg viewBox={closeUp ? CLOSE_UP[id as SceneId].join(' ') : '0 0 400 330'} role="img" aria-label={SCENE_TEXT[id]} className={`day-art block w-full ${className}`} data-m={id}>
      <defs>
        <radialGradient id="day-lamp"><stop stopColor="#FFE08A" stopOpacity=".55" /><stop offset="1" stopColor="#FFE08A" stopOpacity="0" /></radialGradient>
      </defs>
      <rect y="205" width="400" height="60" className="day-sea" />
      <path d="M0 246 Q100 232 200 242 T400 238 V270 H0 Z" fill={LEAF_DEEP} opacity={id === 'bedtime' ? .45 : .75} />
      <rect y="262" width="400" height="68" className="day-ground" />
      {/* The one road that runs through the day. */}
      <rect y="294" width="400" height="28" className="day-road" />
      {[20, 100, 180, 260, 340].map(x => <rect key={x} x={x} y="306" width="40" height="3.6" rx="1.8" fill={CREAM} opacity={id === 'bedtime' ? .35 : .85} />)}
      <g className="day-figures">
        {id === 'morning' && <MorningArt />}
        {id === 'school' && <SchoolArt />}
        {id === 'dinner' && <DinnerArt />}
        {id === 'bedtime' && <BedtimeArt lit={lit} lampOff={lampOff} />}
      </g>
    </svg>
  );
}

/** A hibiscus that opens one petal at a time. */
export function Bloom({ petals, className = 'h-12 w-12' }: { petals: number; className?: string }) {
  return (
    <svg viewBox="-24 -24 48 48" className={`flex-none ${className}`} role="img" aria-label={`${petals} of 5 petals open`}>
      <g className="opacity-20 dark:opacity-40">
        {[0, 72, 144, 216, 288].map(angle => <path key={angle} d={PETAL} transform={`rotate(${angle})`} fill="currentColor" stroke="rgb(var(--surface))" strokeWidth="1.4" />)}
      </g>
      {[0, 72, 144, 216, 288].map((angle, index) => (
        <g key={angle} transform={`rotate(${angle})`}>
          <path d={PETAL} className={`day-petal ${index < petals ? 'is-open' : ''}`} fill={CORAL} stroke={CREAM} strokeWidth="1" />
        </g>
      ))}
      <circle r="3.6" fill={petals ? '#7B2B2C' : 'currentColor'} opacity={petals ? 1 : .3} />
      {petals >= 5 && <><path d="M0 0 L12 -15" stroke={YELLOW} strokeWidth="2" strokeLinecap="round" /><circle cx="13" cy="-16.5" r="2.3" fill={YELLOW} /></>}
    </svg>
  );
}
