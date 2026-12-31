import type { CSSProperties, ReactNode } from 'react';
import { BookOpen } from 'lucide-react';
import { CORAL, CORAL_DEEP, CREAM, INK, LEAF, LEAF_DEEP, SAND, SKIN, SKIN_LIGHT, TEAL, TEAL_DEEP, TEAL_MID, WOOD, YELLOW } from '../art/colors';
import { Head, Hibiscus, PalmTree, Steam, type Hair } from '../art/parts';

/* One drawing for each of our stories, 400 x 200. As the pages turn, the view moves to the part
   the page tells about, so one drawing carries the whole story. The people are invented. */

const SKIN_DEEP = '#AC7148';
const STONE = '#C9BDAE';
const STONE_DARK = '#A39584';
const LILAC = '#B9A2D6';
const LILAC_DEEP = '#7F62A6';

type Arm = 'down' | 'wave' | 'out' | 'hip';
const ARMS: Record<Arm, string> = {
  down: 'M14 -74 Q21 -60 19 -44',
  wave: 'M14 -73 Q27 -78 29 -100',
  out: 'M14 -73 Q22 -60 32 -54',
  hip: 'M14 -73 Q27 -62 15 -52',
};

/** Someone standing, 113 tall, drawn from where their feet are. */
function Person({ x, y, size = 1, skin = SKIN, hair, hairColor, top, bottom = '#584436', left = 'down', right = 'down', dress = false, back = false }: {
  x: number; y: number; size?: number; skin?: string; hair: Hair; hairColor?: string;
  top: string; bottom?: string; left?: Arm; right?: Arm; dress?: boolean;
  /** Seen from behind. */
  back?: boolean;
}) {
  const head = <Head x={0} y={-98} r={15.5} hair={hair} skin={skin} hairColor={hairColor} />;
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      {!back && hair === 'long' && head}
      <path d="M-12 -44 h10 v42 h-10 Z M2 -44 h10 v42 h-10 Z" fill={dress ? skin : bottom} />
      <path d="M-14 0 q0 -6 7 -6 h6 v6 Z M14 0 q0 -6 -7 -6 h-6 v6 Z" fill={INK} />
      <path d={dress ? 'M-22 -22 C-17 -42 -18 -78 0 -80 C18 -78 17 -42 22 -22 Q0 -16 -22 -22 Z' : 'M-16 -40 C-17 -68 -15 -79 0 -80 C15 -79 17 -68 16 -40 Z'} fill={top} />
      <path d={ARMS[left]} transform="scale(-1 1)" fill="none" stroke={skin} strokeWidth="7.5" strokeLinecap="round" />
      <path d={ARMS[right]} fill="none" stroke={skin} strokeWidth="7.5" strokeLinecap="round" />
      <path d="M-6 -86 h12 v7 q-6 5 -12 0 Z" fill={skin} />
      {back ? (
        <>
          <circle cx="-15" cy="-95" r="3.6" fill={skin} /><circle cx="15" cy="-95" r="3.6" fill={skin} />
          {hair === 'bun' && <circle cy="-115" r="7" fill={hairColor ?? INK} />}
          <path d={hair === 'long' ? 'M-16 -97 C-17 -116 17 -116 16 -97 C17 -84 18 -76 14 -70 L-14 -70 C-18 -76 -17 -84 -16 -97 Z' : 'M-15 -96 C-16 -116 16 -116 15 -96 C14 -87 7 -84 0 -84 C-7 -84 -14 -87 -15 -96 Z'} fill={hairColor ?? INK} />
        </>
      ) : hair !== 'long' && head}
    </g>
  );
}

/** People who can leave the picture on a page that isn't about them, so the edge never cuts through one. */
const Who = ({ name, out = '', children }: { name: string; out?: string; children: ReactNode }) => (
  <g className="transition-opacity duration-300 motion-reduce:transition-none" style={{ opacity: out.split(' ').includes(name) ? 0 : 1 }}>{children}</g>
);

const Bush = ({ x, y, w = 60, fill = LEAF_DEEP }: { x: number; y: number; w?: number; fill?: string }) => (
  <path transform={`translate(${x} ${y}) scale(${w / 60})`} d="M0 0 C-3 -14 7 -20 14 -16 C16 -28 34 -29 38 -18 C48 -23 62 -13 60 0 Z" fill={fill} />
);

const Cloud = ({ x, y, size = 1 }: { x: number; y: number; size?: number }) => (
  <path transform={`translate(${x} ${y}) scale(${size})`} d="M0 0 C-8 0 -8 -10 1 -10 C3 -20 19 -21 22 -12 C32 -16 38 -1 28 0 Z" fill={CREAM} opacity=".9" />
);

function Greeting() {
  return (
    <>
      <rect width="400" height="200" fill="#BFE6E8" />
      <circle cx="206" cy="44" r="17" fill={YELLOW} /><Cloud x={232} y={58} /><Cloud x={128} y={38} size={1.2} />
      <path d="M0 118 Q90 92 190 110 T400 100 V200 H0 Z" fill={LEAF} />
      <rect y="142" width="400" height="58" fill="#F0DDBE" />
      {/* Two neighbors' houses, with the road between them. */}
      <path d="M0 54 H92 V146 H0 Z" fill={CREAM} /><path d="M0 44 H102 V56 H0 Z" fill={CORAL} />
      <rect x="22" y="78" width="38" height="28" rx="2" fill={TEAL} /><path d="M41 78 v28 M22 92 h38" stroke={CREAM} strokeWidth="3" />
      <path d="M312 60 H400 V146 H312 Z" fill="#F7D79A" /><path d="M302 50 H400 V62 H302 Z" fill={TEAL_MID} />
      <rect x="346" y="82" width="34" height="64" rx="2" fill={TEAL_DEEP} /><circle cx="373" cy="116" r="2.4" fill={YELLOW} />
      <PalmTree x={285} y={42} base={[296, 146]} scale={.72} nuts />
      <Bush x={-8} y={150} w={84} /><Hibiscus x={14} y={136} scale={.62} /><Hibiscus x={42} y={128} scale={.7} /><Hibiscus x={62} y={140} scale={.52} fill="#F5A598" />
      <Bush x={352} y={152} w={70} fill={LEAF} /><Hibiscus x={376} y={138} scale={.6} fill={YELLOW} />
      <path d="M0 172 H400 V190 H0 Z" fill="#B7A592" opacity=".55" />
      <Person x={150} y={184} size={1.12} hair="kid" skin={SKIN_DEEP} top={TEAL_MID} bottom={INK} right="wave" />
      <Person x={248} y={184} size={1.12} hair="long" skin={SKIN_LIGHT} top={CORAL} dress left="wave" />
      <Hibiscus x={264} y={64} scale={.55} fill={YELLOW} />
    </>
  );
}

function Family({ out }: { out?: string }) {
  return (
    <>
      <rect width="400" height="200" fill="#FFD9AE" />
      <circle cx="304" cy="64" r="20" fill={YELLOW} />
      <rect y="92" width="400" height="40" fill={TEAL} /><path d="M282 102 h44 M290 110 h28" stroke={YELLOW} strokeWidth="3" strokeLinecap="round" />
      <path d="M0 126 Q110 116 220 124 T400 120 V200 H0 Z" fill="#F0DDBE" />
      <PalmTree x={40} y={48} base={[22, 150]} scale={.95} nuts /><PalmTree x={372} y={62} base={[388, 150]} scale={.8} />
      <Bush x={-22} y={156} w={62} /><Bush x={372} y={156} w={60} fill={LEAF} /><Hibiscus x={10} y={142} scale={.55} /><Hibiscus x={390} y={142} scale={.5} fill="#F5A598" />
      {/* Juan on the left, then his father and mother, his sister and his brother. */}
      <Who name="juan" out={out}>
        <Person x={66} y={188} size={.96} hair="kid" skin={SKIN_LIGHT} top={CREAM} bottom={CORAL_DEEP} right="wave" />
        <path d="M51.500 137 h29" stroke={CORAL} strokeWidth="5" />
      </Who>
      <Who name="parents" out={out}>
        <Person x={164} y={180} size={1.3} hair="short" skin={SKIN_DEEP} top={TEAL_MID} left="hip" />
        <Person x={234} y={180} size={1.26} hair="long" top={CORAL} dress />
        <Hibiscus x={253} y={44} scale={.5} fill={YELLOW} />
      </Who>
      <Who name="siblings" out={out}>
        <Person x={300} y={188} size={.9} hair="pigtails" skin={SKIN_LIGHT} top={YELLOW} dress />
        <Person x={352} y={188} size={.96} hair="short" top="#7DB36F" bottom={TEAL_DEEP} right="wave" />
      </Who>
    </>
  );
}

function House() {
  const bed = (x: number, cover: string) => (
    <>
      <rect x={x} y="70" width="5" height="24" rx="2" fill={WOOD} /><rect x={x + 53} y="78" width="4" height="16" rx="2" fill={WOOD} />
      <path d={`M${x + 4} 78 h49 v11 h-49 Z`} fill={cover} /><rect x={x + 6} y="72" width="15" height="9" rx="4" fill={CREAM} />
    </>
  );
  return (
    <>
      <rect width="400" height="200" fill="#BFE6E8" /><Cloud x={14} y={42} size={1.1} /><Cloud x={352} y={30} />
      <path d="M0 130 Q100 112 200 124 T400 116 V200 H0 Z" fill={LEAF} /><rect y="164" width="400" height="36" fill="#F0DDBE" />
      <PalmTree x={28} y={74} base={[18, 168]} scale={.75} nuts />
      {/* A big concrete house with its front wall taken away. */}
      <rect x="58" y="24" width="284" height="142" fill={CREAM} />
      <rect x="48" y="14" width="304" height="12" rx="3" fill={CORAL} /><rect x="48" y="24" width="304" height="4" fill={CORAL_DEEP} />
      <rect x="66" y="32" width="92" height="62" fill="#F9E0AE" /><rect x="164" y="32" width="92" height="62" fill="#BFE0D2" /><rect x="262" y="32" width="72" height="62" fill={LILAC} />
      <rect x="66" y="102" width="122" height="60" fill="#FBE3C4" /><rect x="194" y="102" width="140" height="60" fill="#F6C9B4" />
      <rect x="58" y="94" width="284" height="8" fill="#D9BFA0" /><rect x="58" y="160" width="284" height="8" fill={TEAL_MID} />
      {/* Three bedrooms */}
      <rect x="112" y="40" width="32" height="22" rx="2" fill="#8FCFD6" stroke={CREAM} strokeWidth="3" />{bed(74, TEAL_MID)}
      <rect x="210" y="40" width="32" height="22" rx="2" fill="#8FCFD6" stroke={CREAM} strokeWidth="3" />{bed(172, CORAL)}
      <rect x="298" y="40" width="26" height="20" rx="2" fill="#8FCFD6" stroke={CREAM} strokeWidth="3" />{bed(268, LILAC_DEEP)}
      <Person x={292} y={95} size={.42} hair="kid" skin={SKIN_LIGHT} top={YELLOW} bottom={LILAC_DEEP} right="wave" />
      {/* Kitchen */}
      <rect x="72" y="134" width="70" height="26" fill={TEAL} /><rect x="70" y="130" width="74" height="5" rx="2" fill={CREAM} /><path d="M95 137 v20 M119 137 v20" stroke={TEAL_MID} strokeWidth="2.4" />
      <rect x="74" y="108" width="40" height="4" rx="1.500" fill={WOOD} /><path d="M78 108 v-0 h0 M80 108 v-5 h7 v5 Z M92 108 v-4 h9 v4 Z" fill={CORAL} />
      <path d="M98 121 h24 v7 q0 3 -4 3 h-16 q-4 0 -4 -3 Z" fill={INK} /><g transform="translate(103 118) scale(.55)"><Steam x={0} y={0} /></g>
      <rect x="152" y="116" width="26" height="44" rx="3" fill="#E9F3F3" /><path d="M152 132 h26 M172 121 v6 M172 136 v9" stroke="#9DB9BB" strokeWidth="2.4" />
      {/* Living room */}
      <rect x="248" y="108" width="34" height="20" rx="1.500" fill={TEAL} stroke={WOOD} strokeWidth="3" /><path d="M250 124 q8 -8 15 0 t15 0 v2.500 h-30 Z" fill={LEAF_DEEP} />
      <path d="M232 138 q0 -7 7 -7 h52 q7 0 7 7 v18 h-66 Z" fill={CORAL_DEEP} /><path d="M226 143 q0 -5 5 -5 t5 5 v4 h58 v-4 q0 -5 5 -5 t5 5 v16 h-78 Z" fill={CORAL} />
      <path d="M318 160 v-32" stroke={WOOD} strokeWidth="3" /><path d="M311 114 h14 l5 15 h-24 Z" fill="#FFE08A" />
      <path d="M204 160 v-16 h14 v16 Z" fill="#B4602F" /><path d="M211 144 q-13 -5 -10 -19 q11 4 10 17 q0 -16 12 -18 q1 13 -11 20" fill={LEAF_DEEP} />
      <Bush x={340} y={170} w={56} /><Hibiscus x={358} y={158} scale={.55} /><Hibiscus x={380} y={160} scale={.5} fill={YELLOW} />
    </>
  );
}

function Banyan() {
  const roots = [150, 164, 236, 250, 268, 128, 286];
  return (
    <>
      <rect width="400" height="200" fill="#2F5F61" />
      <circle cx="318" cy="42" r="19" fill="#FBE9B8" /><circle cx="318" cy="42" r="32" fill="#FBE9B8" opacity=".12" />
      <path d="M0 96 Q60 60 130 84 T270 78 T400 88 V200 H0 Z" fill="#285254" />
      <path d="M0 150 Q100 136 200 146 T400 140 V200 H0 Z" fill="#35604A" />
      <path d="M168 200 Q196 172 200 150 L214 150 Q222 176 262 200 Z" fill="#C6A67E" />
      {/* The old banyan. Nobody is drawn in the trees: only the place. */}
      <path d="M168 156 C184 130 178 92 168 62 L240 62 C230 94 226 128 246 156 C236 150 230 152 226 156 C220 148 212 150 207 156 C202 148 194 150 190 156 C184 151 176 151 168 156 Z" fill="#6F4A30" />
      <path d="M190 148 C196 120 194 92 188 66 M208 150 C208 124 208 96 206 66 M224 148 C218 122 220 94 224 66" fill="none" stroke="#553724" strokeWidth="4" strokeLinecap="round" />
      {roots.map((x, index) => <path key={x} d={`M${x} 56 Q${x + (index % 2 ? 4 : -4)} 104 ${x + (index % 2 ? 2 : -2)} ${146 + (index % 3) * 3}`} fill="none" stroke="#6F4A30" strokeWidth={index % 2 ? 3 : 4.4} strokeLinecap="round" />)}
      <path d="M84 68 C70 44 92 24 116 30 C122 4 164 -4 184 12 C204 -8 250 -6 258 16 C288 6 316 28 304 50 C322 68 296 84 278 72 C262 86 238 80 230 70 C216 84 190 82 184 70 C168 84 142 82 136 70 C118 84 92 82 84 68 Z" fill="#3F7A5A" />
      <path d="M104 50 C112 36 130 38 134 48 M168 34 C178 22 196 26 198 38 M232 36 C244 24 262 28 264 42 M150 62 C158 54 172 56 174 64 M210 58 C218 50 232 54 234 62" fill="none" stroke="#5F9A6B" strokeWidth="5" strokeLinecap="round" />
      {[[36, 170, 1], [346, 168, 1.1], [86, 160, .7]].map(([x, y, s]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>{[-70, -40, -12, 16, 44, 72].map(a => <path key={a} transform={`rotate(${a})`} d="M0 0 Q9 -24 0 -46 Q-9 -24 0 0 Z" fill={a % 8 ? '#4C8A60' : '#5F9A6B'} />)}</g>
      ))}
      {/* A grandmother and a child stop at the edge to ask first. */}
      <Person x={236} y={194} size={.68} hair="bun" hairColor="#CFC6BE" top={TEAL_MID} dress back />
      <Person x={270} y={196} size={.52} hair="kid" skin={SKIN_LIGHT} top={YELLOW} bottom={CORAL_DEEP} back left="out" />
    </>
  );
}

function Fiesta({ out }: { out?: string }) {
  const flags = [CORAL, YELLOW, TEAL, CREAM];
  return (
    <>
      <rect width="400" height="200" fill="#FFD9AE" /><Cloud x={232} y={42} size={1.1} /><Cloud x={18} y={34} />
      <path d="M0 116 Q110 92 220 108 T400 96 V200 H0 Z" fill={LEAF} /><rect y="146" width="400" height="54" fill="#F0DDBE" />
      {/* The village church */}
      <path d="M58 72 L108 42 L158 72 V150 H58 Z" fill={CREAM} /><path d="M50 74 L108 36 L166 74 L160 80 L108 47 L56 80 Z" fill={CORAL_DEEP} />
      <path d="M92 40 V16 L108 4 L124 16 V40 L108 30 Z" fill={CREAM} /><path d="M88 19 L108 2 L128 19 L124 23 L108 9 L92 23 Z" fill={CORAL_DEEP} /><path d="M103 30 q0 -10 5 -10 t5 10 Z" fill={YELLOW} />
      <path d="M96 150 v-26 q0 -13 12 -13 t12 13 v26 Z" fill={WOOD} /><circle cx="108" cy="80" r="9" fill={TEAL} /><path d="M108 71 v18 M99 80 h18" stroke={CREAM} strokeWidth="2.500" />
      <path d="M68 128 v-15 q0 -7 6 -7 t6 7 v15 Z M136 128 v-15 q0 -7 6 -7 t6 7 v15 Z" fill={TEAL} />
      <PalmTree x={26} y={66} base={[14, 152]} scale={.72} />
      {/* Flags from the church to the canopy */}
      <path d="M124 34 Q196 78 262 58" fill="none" stroke={INK} strokeWidth="1.400" />
      {[[140, 44], [160, 53], [181, 60], [203, 63], [225, 63], [246, 61]].map(([x, y], index) => <path key={x} d={`M${x - 6} ${y - 1} h12 l-6 12 Z`} fill={flags[index % 4]} />)}
      {/* The canopy and the table */}
      <path d="M212 76 h6 v92 h-6 Z M380 76 h6 v92 h-6 Z" fill="#6F4A30" /><path d="M200 80 L226 52 H372 L398 80 Z" fill={TEAL} /><path d="M200 80 h198 v3 q-8.250 9 -16.500 0 t-16.500 0 t-16.500 0 t-16.500 0 t-16.500 0 t-16.500 0 t-16.500 0 t-16.500 0 t-16.500 0 t-16.500 0 t-16.500 0 t-16.500 0 Z" fill={TEAL_MID} />
      <Who name="cooks" out={out}>
        <Head x={244} y={112} r={15} hair="long" /><path d="M224 174 V152 C224 134 232 128 244 128 C256 128 264 134 264 152 V174 Z" fill={CORAL} /><path d="M238 124 h12 v6 q-6 5 -12 0 Z" fill={SKIN} /><Hibiscus x={258} y={101} scale={.48} fill={YELLOW} />
        <path d="M280 174 V152 C280 134 288 127 302 127 C316 127 324 134 324 152 V174 Z" fill={CREAM} /><Head x={302} y={111} r={15.500} hair="short" skin={SKIN_DEEP} />
        <path d="M340 174 V154 C340 138 348 131 358 131 C368 131 376 138 376 154 V174 Z" fill={TEAL_MID} /><Head x={358} y={115} r={14} hair="bun" hairColor="#CFC6BE" skin={SKIN_LIGHT} />
      </Who>
      <path d="M210 160 H390 L396 172 H204 Z" fill="#E77565" /><path d="M204 172 H396 V190 H204 Z" fill={CORAL} />{[222, 254, 286, 318, 350, 382].map(x => <Hibiscus key={x} x={x - 4} y={183} scale={.36} fill="#F5A598" />)}
      {/* Kelaguen, red rice and soup */}
      <ellipse cx="238" cy="164" rx="23" ry="5" fill={TEAL_DEEP} /><path d="M219 162 C221 152 230 151 238 150 C247 150 255 153 257 162 Z" fill="#F3E3C2" /><path d="M226 157 l3 -3 M236 154 l4 1 M246 158 l3 -3 M232 160 l3 1" stroke={LEAF_DEEP} strokeWidth="2" strokeLinecap="round" /><path d="M242 156 l3 1 M229 159 l2 -1 M250 160 l2 0" stroke={CORAL} strokeWidth="2.200" strokeLinecap="round" />
      <path d="M280 160 C281 146 291 143 301 143 C312 143 321 147 322 160 Z" fill="#D9622B" /><path d="M290 153 l3 -1 M299 149 l3 1 M309 153 l3 -1 M296 157 l3 0 M305 158 l3 -1" stroke="#F2A071" strokeWidth="1.800" strokeLinecap="round" /><path d="M276 159 h50 q-2 10 -13 11 h-24 q-11 -1 -13 -11 Z" fill={CREAM} />
      <path d="M344 157 h38 v7 q0 7 -8 7 h-22 q-8 0 -8 -7 Z" fill="#4A3A33" /><ellipse cx="363" cy="157" rx="19" ry="5" fill="#6B564B" /><ellipse cx="363" cy="157" rx="16" ry="3.600" fill="#E0913E" /><circle cx="357" cy="157" r="2" fill={LEAF} /><circle cx="368" cy="158" r="2" fill={LEAF_DEEP} />
      <g transform="translate(359 152) scale(.6)"><Steam x={0} y={0} /></g>
      <Who name="kids" out={out}>
        <Person x={150} y={190} size={.66} hair="pigtails" skin={SKIN_LIGHT} top={YELLOW} dress left="wave" /><Person x={184} y={194} size={.62} hair="kid" top={TEAL_MID} bottom={INK} right="wave" />
      </Who>
    </>
  );
}

/** A pillar with its capstone, from the middle of its base. */
const Latte = ({ x, y, size = 1 }: { x: number; y: number; size?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path d="M-17 0 L-11 -66 H11 L17 0 Z" fill={STONE} /><path d="M4 -66 H11 L17 0 H5 Z" fill={STONE_DARK} opacity=".6" />
    <path d="M-29 -98 H29 C29 -76 17 -64 0 -64 C-17 -64 -29 -76 -29 -98 Z" fill="#D8CDBF" /><path d="M10 -98 H29 C29 -76 17 -64 0 -64 C9 -70 14 -82 10 -98 Z" fill={STONE_DARK} opacity=".55" />
    <path d="M-29 -98 Q0 -106 29 -98 Q0 -92 -29 -98 Z" fill="#EAE2D7" />
    <path d="M-10 -18 l3 -4 M-6 -42 l4 2 M-16 -86 l5 3 M2 -30 l3 3" stroke={STONE_DARK} strokeWidth="2.200" strokeLinecap="round" />
  </g>
);

function LatteStones({ out }: { out?: string }) {
  return (
    <>
      <rect width="400" height="200" fill="#F9C3A4" /><path d="M0 0 H400 V48 Q200 70 0 48 Z" fill="#F5A598" opacity=".45" />
      <circle cx="196" cy="88" r="21" fill={YELLOW} />
      <rect y="100" width="400" height="44" fill={TEAL} /><path d="M176 108 h40 M184 115 h24" stroke={YELLOW} strokeWidth="3" strokeLinecap="round" />
      <path d="M216 148 q46 -12 92 -6 t92 -8 V200 H216 Z" fill="#F0DDBE" />
      <path d="M0 78 C24 54 52 66 60 80 C82 62 118 72 122 92 C142 88 156 104 150 122 C190 124 216 134 240 146 V200 H0 Z" fill={LEAF_DEEP} />
      <path d="M0 146 Q120 132 250 150 T400 156 V200 H0 Z" fill="#7DA867" />
      <PalmTree x={30} y={34} base={[14, 150]} scale={.95} nuts /><PalmTree x={374} y={58} base={[388, 152]} scale={.78} />
      <Latte x={92} y={148} size={.52} /><Latte x={136} y={150} size={.52} /><Latte x={184} y={152} size={.52} />
      <Latte x={242} y={184} size={1.32} />
      <Who name="people" out={out}>
        <Person x={316} y={188} size={.82} hair="bun" hairColor="#CFC6BE" top={CORAL} dress left="out" />
        <Person x={352} y={190} size={.56} hair="kid" skin={SKIN_LIGHT} top={CREAM} bottom={TEAL_DEEP} left="down" />
      </Who>
      <Bush x={-10} y={190} w={70} fill={LEAF} /><Hibiscus x={20} y={176} scale={.6} /><Hibiscus x={44} y={182} scale={.5} fill={SAND} />
    </>
  );
}

/** Where the drawing is seen from. */
interface View {
  /** Left edge, top edge and width of what is in view. The height is half the width. */
  at: [x: number, y: number, width: number];
  /** The top edge on a short phone, where the picture is lower and shows a strip three times as wide as it is high. */
  low?: number;
  /** Who isn't on this page. */
  out?: string;
}

interface Scene {
  art: (out?: string) => ReactNode;
  text: string;
  /** The side to keep where a list crops the drawing to a narrower shape. */
  keep: 'xMin' | 'xMid' | 'xMax';
  pages: View[];
}

const all = (low: number, out?: string): View => ({ at: [0, 0, 400], low, out });

const SCENES: Record<string, Scene> = {
  'hafa-adai-maria': {
    art: () => <Greeting />, keep: 'xMid', pages: [{ at: [16, 36, 190] }, { at: [190, 36, 190] }, all(54)],
    text: 'Two friends wave to each other on a village road, with houses, a palm and hibiscus around them.',
  },
  'i-familia-hu': {
    art: out => <Family out={out} />, keep: 'xMin',
    pages: [{ at: [0, 62, 150], out: 'parents siblings' }, { at: [112, 18, 176], out: 'juan siblings' }, { at: [250, 66, 150], out: 'juan parents' }, all(28)],
    text: 'A father and mother with their two sons and a daughter by the sea.',
  },
  'i-gima-hu': {
    art: () => <House />, keep: 'xMid', pages: [all(20), { at: [50, 10, 300], low: 32 }, { at: [244, 26, 138] }],
    text: 'A big house with its front open: three bedrooms upstairs, one of them small and purple, and a kitchen and a living room below.',
  },
  'i-taotaomona': {
    art: () => <Banyan />, keep: 'xMid', pages: [all(64), { at: [166, 80, 220], low: 110 }, { at: [184, 106, 176] }, all(64)],
    text: 'A grandmother and a child stop at the edge of the jungle, in front of a very old banyan tree.',
  },
  'i-fiesta': {
    art: out => <Fiesta out={out} />, keep: 'xMax',
    pages: [all(56), { at: [0, 0, 300], low: 0, out: 'cooks kids' }, { at: [200, 84, 200], out: 'kids' }, { at: [112, 50, 288], low: 96 }],
    text: 'A village fiesta: a church with flags, and people behind a table of food.',
  },
  'i-latte-stones': {
    art: out => <LatteStones out={out} />, keep: 'xMax',
    pages: [all(40), { at: [104, 40, 290], low: 40, out: 'people' }, { at: [0, 46, 300], low: 40, out: 'people' }, { at: [100, 42, 296], low: 40 }],
    text: 'Latte stones between the jungle and the sea. A grandmother shows a child the one in front.',
  },
};

// eslint-disable-next-line react-refresh/only-export-components
export const hasDrawing = (id: string) => id in SCENES;

/** The whole drawing, for a list. It fills whatever shape it is given. A story without one gets a plain tile, so the rows stay in line. */
export function StoryPicture({ id, className = '' }: { id: string; className?: string }) {
  const scene = SCENES[id];
  if (!scene) return <span aria-hidden="true" className={`grid aspect-[2/1] place-items-center bg-surface-subtle text-muted ${className}`}><BookOpen className="h-8 w-8" /></span>;
  return <svg viewBox="0 0 400 200" preserveAspectRatio={`${scene.keep}YMid slice`} aria-hidden="true" focusable="false" className={`story-art ${className}`}>{scene.art()}</svg>;
}

const move = (x: number, y: number, width: number) => `scale(${400 / width}) translate(${-x / 4}%, ${-y / 2}%)`;

/** The same view in a strip three times as wide as it is high: as high as before, with more to the sides. */
function strip({ at: [x, y, width], low }: View) {
  const wide = Math.min(400, width * 1.5), high = wide / 3;
  return move(Math.min(400 - wide, Math.max(0, x + (width - wide) / 2)), Math.min(200 - high, low ?? y + (width / 2 - high) / 2), wide);
}

/** The drawing on a page of the story, showing the part that page tells about. */
export function StoryScene({ id, page, className = '' }: { id: string; page: number; className?: string }) {
  const scene = SCENES[id];
  if (!scene) return null;
  const view = scene.pages[page] ?? all(40);
  return (
    <div className={`aspect-[2/1] overflow-hidden small:aspect-[3/1] ${className}`}>
      <svg viewBox="0 0 400 200" role="img" aria-label={scene.text} focusable="false"
        className="story-art story-view block w-full origin-top-left transition-transform duration-500 ease-in-out motion-reduce:transition-none"
        style={{ '--view': move(...view.at), '--strip': strip(view) } as CSSProperties}>
        {scene.art(view.out)}
      </svg>
    </div>
  );
}
