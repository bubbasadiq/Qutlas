import type { FixingId } from '../lib/draw/fixings';

// A small cut-through picture of each joint: one piece light, the other dark, and what holds them in amber.
const r = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}z`;
const dot = (x: number, y: number, n = 2.4) => `M${x - n} ${y}a${n} ${n} 0 1 0 ${2 * n} 0a${n} ${n} 0 1 0 ${-2 * n} 0z`;
type Bits = { a?: string; b?: string; w?: string; l?: string };
const T = { a: r(5, 25, 46, 7), b: r(24.5, 5, 7, 20) };
const lap = { a: r(5, 20, 32, 6), b: r(19, 14, 32, 6) };
const butt = { a: r(5, 15, 23, 8), b: r(28, 15, 23, 8) };
const sheets = { a: r(5, 20, 32, 3), b: r(19, 17, 32, 3) };
const through = (head: string, tail: string) => ({ ...lap, w: `${r(27, 12, 2.6, 16)}${head}${tail}` });
const hex = r(24, 9.5, 8.6, 4.5);
const nut = r(24, 26, 8.6, 4.5);
const dome = 'M23.5 14a4.8 4.4 0 0 1 9.600 0z';
const screw = (x: number, y: number, long: number) => `M${x - 3} ${y}h6l-1.800 2.500v${long - 5}l-1.200 2.500-1.200-2.500V${y + 2.5}z`;
const nail = (x: number, y: number, long: number) => `${r(x - 2.6, y - 1.4, 5.2, 1.4)}${r(x - 0.7, y, 1.4, long)}`;
const zig = 'M19 13h18v3H19zM19 22h18v3H19z';

const pictures: Record<FixingId, Bits> = {
  fillet: { ...T, w: 'M24.500 25h-7l7-7zM31.500 25h7l-7-7z' },
  stitch: { a: r(5, 23, 46, 9), b: r(5, 9, 46, 9), w: `${r(8, 18, 9, 5)}${r(24, 18, 9, 5)}${r(40, 18, 9, 5)}` },
  tack: { a: r(5, 23, 46, 9), b: r(5, 9, 46, 9), w: `${dot(11, 20.5)}${dot(28, 20.5)}${dot(45, 20.5)}` },
  butt: { a: r(5, 16, 22, 6), b: r(29, 16, 22, 6), w: 'M24 16q4-3.500 8 0h-3v6h-2v-6z' },
  vee: { a: 'M5 13h16l6 12H5z', b: 'M51 13H35l-6 12h22z', w: 'M21 13q7-4 14 0l-6 12h-2z' },
  doublevee: { a: 'M5 10h15l7 9-7 9H5z', b: 'M51 10H36l-7 9 7 9h15z', w: 'M20 10q8-4 16 0l-7 9 7 9q-8 4-16 0l7-9z' },
  bevel: { a: r(5, 25, 46, 7), b: 'M24 5h8v12l-6 8h-2z', w: 'M32 17l6 8H26z' },
  ugroove: { a: 'M5 10h13q1 14 8 15v3H5z', b: 'M51 10H38q-1 14-8 15v3h21z', w: 'M18 10q10-4 20 0-1 14-8 15v3h-4v-3q-7-1-8-15z' },
  corner: { a: r(9, 12, 7, 20), b: r(16, 5, 34, 7), w: 'M9 12a7 7 0 0 1 7-7v7z' },
  lap: { ...lap, w: 'M37 20h6l-6 6zM19 20h-6l6-6z' },
  plug: { ...lap, w: 'M23 14q5-3 10 0l-2 6h-6z' },
  slot: { a: r(5, 23, 46, 9), b: r(5, 7, 46, 16), w: 'M16 12h24a3 3 0 0 1 0 6H16a3 3 0 0 1 0-6z' },
  spot: { ...sheets, w: 'M24 20a4 1.800 0 1 0 8 0a4 1.800 0 1 0-8 0z' },
  seam: { ...sheets, w: 'M20 20a16 1.500 0 1 0 16 0a16 1.500 0 1 0-16 0z' },
  stud: { a: r(5, 24, 46, 7), b: r(5, 17, 46, 7), w: `${r(26, 6, 4, 18)}${r(23, 11, 10, 6)}M23 24h10l-3-3h-4z` },
  flare: { a: r(5, 25, 46, 6), b: dot(28, 15.5, 9.5), w: 'M23 23.500l-6 1.500h8zM33 23.500l6 1.500h-8z' },
  pop: through(dome, 'M24.500 26h7.600l-1.500 4h-4.600z'),
  popflat: through('M23 14h10.600l-3 3h-4.600z', 'M24.500 26h7.600l-1.500 4h-4.600z'),
  sealed: through(dome, r(25, 26, 6.6, 6)),
  solid: through(dome, 'M23.500 26a4.800 4.400 0 0 0 9.600 0z'),
  lockbolt: through(dome, `${r(24.5, 26, 7.6, 3)}${r(26, 29, 4.6, 4)}`),
  drive: through(`${dome}${r(27.4, 6, 1.8, 5)}`, 'M25 26h6.600l2 3h-2.500l-2.800-2-2.800 2H23z'),
  bolt: through(hex, `${nut}${r(27, 30, 2.6, 2.5)}`),
  csk: through('M22.500 14h11.600l-4 4h-3.600z', `${nut}${r(27, 30, 2.6, 2.5)}`),
  tapped: { a: r(5, 20, 34, 12), b: r(17, 13, 34, 7), w: `${r(26.5, 13, 3.4, 15)}${r(23.8, 8.5, 8.8, 4.5)}` },
  rivnut: { a: r(5, 20, 32, 3), b: r(19, 14, 32, 6), w: `${hex}${r(26.6, 14, 3.4, 17)}M23 23h10v3h-2v5h-6v-5h-2z` },
  weldnut: through(hex, 'M22 26h12.600l-2 5h-8.600z'),
  tek: { ...sheets, w: `${r(23, 12, 10, 1.6)}${r(25, 8, 6, 4)}M26.500 17h3v10l-1.500 4-1.500-4z` },
  ubolt: { a: r(5, 24, 46, 5), b: dot(28, 15.5, 8), w: 'M17 32V15a11 11 0 0 1 22 0v17h-3V15a8 8 0 0 0-16 0v17z' },
  woodscrew: { ...lap, a: r(5, 20, 34, 12), w: screw(28, 14, 14) },
  pocket: { ...T, a: r(5, 23, 46, 10), b: r(22, 4, 12, 19), w: 'M33 11l2 1.500-7 15-2.500 2 .3-3.500z' },
  confirmat: { a: r(5, 5, 9, 28), b: r(14, 13, 37, 10), w: 'M5 14.500h5v2h22l3 1.500-3 1.500H10v2H5z' },
  coachbolt: through('M22 14a6.300 5.500 0 0 1 12.600 0z', `${r(22.5, 26, 11.6, 1.6)}${r(24, 27.6, 8.6, 4)}`),
  coachscrew: { ...lap, a: r(5, 20, 34, 13), w: `${r(22.5, 12.4, 11.6, 1.6)}${r(24, 8, 8.6, 4.4)}M26 14h5v13l-2.500 4-2.500-4z` },
  insert: { a: r(5, 20, 34, 13), b: r(17, 14, 34, 6), w: `${hex}${r(26.6, 14, 3.4, 13)}M23.500 20h3v9h3.600v-9h3v11h-9.600z` },
  barrel: { a: r(5, 5, 9, 28), b: r(14, 12, 37, 13), w: `${r(2.5, 14.5, 2.5, 8)}${r(5, 17, 29, 3)}${dot(32, 18.5, 4)}` },
  grooved: { a: 'M5 20h26v-6H23v3H20v-6h14v12H5z', b: 'M51 17H37v9H22v-3h12v-9h17z' },
  standing: { a: 'M5 28h20V8h9v9h-3v-6h-3v20H5z', b: 'M51 28H31V14h-1.500v17H51z' },
  pittsburgh: { a: 'M8 5h3v22h8v-8h3v11H8z', b: 'M51 25H25v-9h-3v-3h6v9h23z' },
  snaplock: { a: 'M8 5h3v22h9V17h3v13H8z', b: 'M51 24H28v-9l-4 3v-4l7-4v11h20z' },
  scleat: { a: r(5, 17, 20, 3), b: r(31, 17, 20, 3), w: 'M14 13h24v3H14zM17 21h24v3H17zM35 16h3v5h-3zM17 18h3v3h-3z' },
  drivecleat: { a: 'M5 22h20v-9h-7v3h4v3H5z', b: 'M51 22H31v-9h7v3h-4v3h17z', w: 'M14 8h28v10h-3v-7H17v7h-3z' },
  hem: { a: 'M5 20h33v-7H22v3h13v1H5z', b: 'M51 17H40v7H24v3h19v-7h8z' },
  clinch: { a: 'M5 20h15l2 8h12l2-8h1v3h1l-2 8H20l-2-8H5z', b: 'M19 17h4l2 8h6l2-8h18v3H35l-2 8H23l-2-8h-2z' },
  tabs: { a: `${r(5, 22, 17, 6)}${r(34, 22, 17, 6)}`, b: 'M15 5h26v17h-7v9H22v-9h-7z' },
  twist: { a: `${r(5, 20, 19, 5)}${r(32, 20, 19, 5)}`, b: 'M15 5h26v15h-9v5l4 7H20l4-7v-5h-9z' },
  braze: { ...T, w: 'M24.500 25h-4q4-1 4-6zM31.500 25h4q-4-1-4-6z' },
  silver: { ...lap, w: r(19, 19, 18, 2.2) },
  soft: { ...sheets, w: `${r(19, 19.2, 18, 1.8)}M37 20h4l-4 3zM19 20h-4l4-3z` },
  sweat: { a: `${r(5, 9, 28, 4)}${r(5, 25, 28, 4)}`, b: `${r(22, 14.5, 29, 4)}${r(22, 19.5, 29, 4)}`, w: `${r(22, 13, 11, 1.5)}${r(22, 23.5, 11, 1.5)}` },
  buttwood: { a: r(5, 23, 46, 10), b: r(22, 4, 12, 19) },
  tenon: { a: 'M5 18h19v9h8v-9h19v14H5z', b: 'M20 4h16v14h-4v9h-8v-9h-4z' },
  throughtenon: { a: `${r(5, 18, 19, 12)}${r(32, 18, 19, 12)}`, b: 'M20 4h16v14h-4v14h-8V18h-4z' },
  wedged: { a: `${r(5, 18, 17, 12)}${r(34, 18, 17, 12)}`, b: 'M20 4h16v14h-2v13H22V18h-2z', w: 'M25 32l1.500-11L28 32zM29 32l1.500-11L32 32z' },
  pinned: { a: 'M5 18h19v9h8v-9h19v14H5z', b: 'M20 4h16v14h-4v9h-8v-9h-4z', w: dot(28, 22.5, 2.2) },
  bridle: { a: `${r(5, 14, 40, 5)}${r(5, 25, 40, 5)}`, b: 'M29 4h16v10h0v5H29zM29 25h16v7H29zM34 18h6v8h-6z' },
  halving: { a: 'M5 14h16v8h14v-8h16v14H5z', b: r(21, 8, 14, 14) },
  mitre: { a: 'M8 32V6l12 12v14z', b: 'M8 6h42v12H20z' },
  splined: { a: 'M8 32V6l12 12v14z', b: 'M8 6h42v12H20z', w: 'M10 16l7-8 1.800 1.500-7 8z' },
  housing: { a: 'M5 20h17v5h12v-5h17v12H5z', b: r(22, 4, 12, 21) },
  rebate: { a: 'M8 5h12v17h-6v10H8z', b: r(14, 22, 37, 10) },
  slidingtail: { a: 'M5 20h18l-3 8h16l-3-8h18v12H5z', b: 'M23 4h10v16l3 8H20l3-8z' },
  dovetail: { a: 'M5 5h16v5l9-2v7l-9-2v8l9-2v8l-9-2v7H5z', b: 'M51 5H21v5l9-2v7l-9-2v8l9-2v8l-9-2v7h30z' },
  halfblind: { a: 'M5 5h16v5l9-2v7l-9-2v8l9-2v8l-9-2v7H5z', b: 'M51 5H21v5l9-2v7l-9-2v8l9-2v8l-9-2v7h30z', w: r(34, 5, 2, 27) },
  finger: { a: 'M5 5h15v5h9v6h-9v5h9v6h-9v5H5z', b: 'M51 5H20v5h9v6h-9v5h9v6h-9v5h31z' },
  tongue: { a: 'M5 12h20v5h7v4h-7v5H5z', b: 'M51 12H25v5h7v4h-7v5h26z' },
  scarf: { a: 'M5 14h12l24 11H5z', b: 'M51 14H17l24 11h10z' },
  dowel: { ...T, a: r(5, 21, 46, 12), b: r(20, 4, 16, 17), w: r(26, 12, 4, 16) },
  biscuit: { ...butt, a: r(5, 11, 23, 16), b: r(28, 11, 23, 16), w: 'M18 19q10-6 20 0-10 6-20 0z' },
  domino: { a: r(5, 11, 23, 16), b: r(28, 11, 23, 16), w: 'M20 16.500h16a2.500 2.500 0 0 1 0 5H20a2.500 2.500 0 0 1 0-5z' },
  nail: { a: r(5, 20, 46, 12), b: r(5, 12, 46, 8), w: `${nail(18, 12, 16)}${nail(38, 12, 16)}` },
  lost: { a: r(5, 20, 46, 12), b: r(5, 12, 46, 8), w: `${r(17, 13.5, 2, 15)}${r(37, 13.5, 2, 15)}` },
  pin: { a: r(5, 19, 46, 12), b: r(5, 15, 46, 4), w: `${r(17.5, 13.5, 1.2, 13)}${r(27.5, 13.5, 1.2, 13)}${r(37.5, 13.5, 1.2, 13)}` },
  clout: { a: r(5, 19, 46, 13), b: r(5, 16, 46, 3), w: `${r(13, 14, 10, 2)}${r(17, 16, 2, 11)}${r(33, 14, 10, 2)}${r(37, 16, 2, 11)}` },
  staple: { a: r(5, 20, 46, 12), b: r(5, 14, 46, 6), w: 'M21 12.500h14V27h-1.600V14H22.600v13H21z' },
  pva: { a: r(5, 21, 46, 11), b: r(5, 8, 46, 11), w: r(5, 19, 46, 2) },
  pu: { a: r(5, 22, 46, 10), b: r(5, 8, 46, 10), w: 'M3 18h50v4H3z' },
  contact: { a: r(5, 18, 46, 13), b: r(5, 12, 46, 4), w: r(5, 16, 46, 2) },
  hide: { ...T, w: `${dot(22, 23.5, 2.2)}${dot(34, 23.5, 2.2)}` },
  epoxy: { ...lap, a: r(5, 21, 32, 6), b: r(19, 12, 32, 6), w: r(19, 18, 18, 3) },
  mma: { ...lap, a: r(5, 21, 32, 6), b: r(19, 12, 32, 6), w: `${r(20, 18, 16, 3)}M36 18h3l-2 3h-1z` },
  tape: { a: r(5, 22, 46, 7), b: r(5, 10, 46, 7), w: `${r(10, 17, 12, 5)}${r(34, 17, 12, 5)}` },
  silicone: { ...T, w: 'M24.500 25h-6q6-1 6-6zM31.500 25h6q-6-1-6-6z' },
  uv: { ...T, b: r(24.5, 5, 7, 18.5), w: r(24.5, 23.5, 7, 1.5), l: 'M40 6l-5 12M46 9l-7 10' },
  solvent: { ...T, w: r(24.5, 23.5, 7, 3) },
  resin: { ...butt, a: r(5, 11, 22, 15), b: r(29, 11, 22, 15), w: r(27, 11, 2, 15) },
  bracket: { a: r(5, 26, 46, 6), b: r(16, 4, 8, 22), w: `M24 9h3v14h14v3H24z${dot(29, 13.5, 1.6)}${dot(36, 21, 1.6)}` },
  gusset: { a: r(5, 26, 46, 6), b: r(14, 4, 8, 22), w: 'M22 9l17 17H22z' },
  mending: { ...butt, w: `${r(15, 11, 26, 4)}${dot(20, 9.5, 1.6)}${dot(36, 9.5, 1.6)}` },
  cam: { a: r(5, 5, 9, 28), b: r(14, 12, 37, 13), w: `${r(9, 17, 14, 3)}${dot(27, 18.5, 5)}` },
  spigot: { a: `${r(5, 8, 22, 4)}${r(5, 25, 22, 4)}`, b: `${r(29, 8, 22, 4)}${r(29, 25, 22, 4)}`, w: `${r(16, 12, 24, 3.5)}${r(16, 21.5, 24, 3.5)}` },
  socket: { a: r(5, 12, 22, 13), b: r(29, 12, 22, 13), w: zig, l: 'M21 13v3M25 13v3M29 13v3M33 13v3M21 22v3M25 22v3M29 22v3M33 22v3' },
  flange: { a: `${r(5, 13, 19, 11)}${r(23, 5, 4, 27)}`, b: `${r(32, 13, 19, 11)}${r(29, 5, 4, 27)}`, w: `${r(20, 7.5, 16, 2.6)}${r(20, 27, 16, 2.6)}` },
  clamp: { a: r(5, 15, 46, 8), b: r(24, 4, 8, 28), w: 'M18 10h20v17H18zM24 15h8v8h-8z' },
  standoff: { a: r(5, 27, 46, 5), b: r(5, 12, 46, 4), w: `${r(12, 16, 6, 11)}${r(11, 9, 8, 3)}${r(38, 16, 6, 11)}${r(37, 9, 8, 3)}` },
  glassclamp: { a: r(5, 5, 8, 28), b: r(20, 16, 31, 5), w: 'M13 10h16v5H18v7h11v5H13z' },
  anchor: { a: r(5, 21, 46, 12), b: r(18, 4, 20, 17), w: `${r(22, 11, 3, 18)}${r(31, 11, 3, 18)}` },
  pads: { a: r(5, 23, 46, 8), b: r(5, 10, 46, 9), w: `${r(9, 19, 9, 4)}${r(38, 19, 9, 4)}` },
};
export default function JointPicture({ of }: { of: FixingId }) {
  const { a, b, w, l } = pictures[of];
  return <svg viewBox="0 0 56 37" className="joint-picture" aria-hidden="true">{a && <path d={a} className="is-a" />}{b && <path d={b} className="is-b" fillRule={of === 'clamp' ? 'evenodd' : undefined} />}{w && <path d={w} className="is-w" fillRule={['clamp'].includes(of) ? 'evenodd' : undefined} />}{l && <path d={l} className="is-l" />}</svg>;
}
