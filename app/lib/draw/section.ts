// The shapes long steel and timber come in. A section is named by its kind and sizes, for example pipe-48.3x2.5 or tube-60x40x2.
import { sections } from '../steel.ts';
import type { Loop } from './shapes.ts';

export type Profile = { kind: string; w: number; h: number; t: number; loops: Loop[]; area: number; name: string; round: boolean; priced: boolean };
export const kinds: Record<string, { name: string; sizes: string[] }> = {
  tube: { name: 'Tube', sizes: sections.filter((one) => one.id.startsWith('tube')).map((one) => one.id) },
  pipe: { name: 'Round pipe', sizes: sections.filter((one) => one.id.startsWith('pipe')).map((one) => one.id) },
  angle: { name: 'Angle', sizes: sections.filter((one) => one.id.startsWith('angle')).map((one) => one.id) },
  flat: { name: 'Flat bar', sizes: sections.filter((one) => one.id.startsWith('flat')).map((one) => one.id) },
  rod: { name: 'Round bar', sizes: [6, 8, 10, 12, 16, 20, 25, 32].map((d) => `rod-${d}`) },
  bar: { name: 'Square bar', sizes: [10, 12, 16, 20, 25].map((d) => `bar-${d}`) },
  channel: { name: 'Channel', sizes: ['channel-75x40x5', 'channel-100x50x5', 'channel-125x65x6', 'channel-150x75x6.5', 'channel-200x75x8.5'] },
  beam: { name: 'Beam', sizes: ['beam-100x55x5', 'beam-120x64x5', 'beam-140x73x6', 'beam-160x82x6', 'beam-200x100x7'] },
  timber: { name: 'Timber', sizes: ['timber-50x50', 'timber-50x75', 'timber-50x100', 'timber-50x150', 'timber-75x75', 'timber-100x100'] },
};
const circle = (r: number, n = 48): Loop => Array.from({ length: n }, (_, i) => [r * Math.cos((i * 2 * Math.PI) / n), r * Math.sin((i * 2 * Math.PI) / n)]);
const box = (w: number, h: number): Loop => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
const areaOf = (loop: Loop) => Math.abs(loop.reduce((sum, [x, y], i) => { const [a, b] = loop[(i + 1) % loop.length]; return sum + x * b - a * y; }, 0) / 2);
const plain = (n: number) => String(Math.round(n * 100) / 100);

const known = new Map<string, Profile | null>();
export function profileOf(id: string): Profile | null {
  if (known.has(id)) return known.get(id)!;
  const made = read(id);
  if (known.size > 500) known.clear();
  known.set(id, made);
  return made;
}
function read(id: string): Profile | null {
  const [kind, rest = ''] = id.split('-');
  const n = rest.split('x').map(Number);
  if (!kinds[kind] || !n.length || n.some((one) => !(one > 0) || one > 600)) return null;
  const listed = sections.find((one) => one.id === id);
  const make = (w: number, h: number, t: number, loops: Loop[], words: string, round = false): Profile => ({ kind, w, h, t, loops, round, area: areaOf(loops[0]) - loops.slice(1).reduce((sum, loop) => sum + areaOf(loop), 0), name: listed ? `${kinds[kind].name} ${listed.label.replace(/ \(.*/, '').replace(/^(Angle|Flat bar|Flat|Pipe|Tube)\s*/i, '')}` : `${kinds[kind].name} ${words}`, priced: Boolean(listed) });
  const [a, b, c] = n;
  if (kind === 'pipe') return b < a / 2 ? make(a, a, b, [circle(a / 2), circle(a / 2 - b)], `${plain(a)}mm across, ${plain(b)}mm wall`, true) : null;
  if (kind === 'rod') return make(a, a, a / 2, [circle(a / 2, 36)], `${plain(a)}mm`, true);
  if (kind === 'bar') return make(a, a, a, [box(a, a)], `${plain(a)}mm`);
  if (kind === 'timber') return make(a, b ?? a, a, [box(a, b ?? a)], `${plain(a)} x ${plain(b ?? a)}mm`);
  if (kind === 'flat') return b ? make(b, a, b, [box(b, a)], `${plain(a)} x ${plain(b)}mm`) : null;
  if (kind === 'tube') return c && c < Math.min(a, b) / 2 ? make(b, a, c, [box(b, a), box(b - 2 * c, a - 2 * c)], `${plain(a)} x ${plain(b)} x ${plain(c)}mm`) : null;
  if (kind === 'angle') { const t = c ?? b; const o = -a / 2; return t && t < a ? make(a, a, t, [[[o, o], [o + a, o], [o + a, o + t], [o + t, o + t], [o + t, o + a], [o, o + a]]], `${plain(a)} x ${plain(t)}mm`) : null; }
  if (!c) return null;
  const [x, y] = [b / 2, a / 2];
  if (kind === 'channel') return make(b, a, c, [[[-x, -y], [x, -y], [x, -y + c], [-x + c, -y + c], [-x + c, y - c], [x, y - c], [x, y], [-x, y]]], `${plain(a)} x ${plain(b)} x ${plain(c)}mm`);
  return make(b, a, c, [[[-x, -y], [x, -y], [x, -y + c], [c / 2, -y + c], [c / 2, y - c], [x, y - c], [x, y], [-x, y], [-x, y - c], [-c / 2, y - c], [-c / 2, -y + c], [-x, -y + c]]], `${plain(a)} x ${plain(b)} x ${plain(c)}mm`);
}
// A profile turned a quarter at a time round its own run.
export const spun = ({ loops }: Profile, quarters = 0): Loop[] => loops.map((loop) => loop.map(([x, y]): [number, number] => [[x, y], [-y, x], [-x, -y], [y, -x]][((quarters % 4) + 4) % 4] as [number, number]));
export const reachIn = (profile: Profile, quarters = 0) => (quarters % 2 ? { across: profile.w, deep: profile.h } : { across: profile.h, deep: profile.w }); // how tall it looks from the front, and how far it goes in
export const plainTube = (id?: string) => !id || /^tube-(20x20x1.5|25x25x1.5|40x40x2|50x50x2|60x60x2|75x75x3|100x100x3)$/.test(id);
export const nearest = (kind: string, size: number) => kinds[kind].sizes.map((id) => ({ id, by: Math.abs(profileOf(id)!.h - size) })).sort((a, b) => a.by - b.by)[0].id;
