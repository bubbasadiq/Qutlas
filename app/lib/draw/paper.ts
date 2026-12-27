// What every sheet of a drawing shares: the size of the paper, words over several lines, and sizes put on by hand.
import { ink, type Art, type Point } from './art.ts';
import type { Dim } from './more.ts';

export const PAGE = { w: 297, h: 210, edge: 12 };

export function wrap(text: string, most: number) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last && last.length + word.length + 1 > most) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}

// A size put on by hand, in the same hand as the sizes round the outside.
export function dimArt({ a, b, off }: Dim, place: (p: Point) => Point, size: number, say: (n: number) => string = (n) => String(Math.round(n))): Art[] {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (long < 0.5) return [];
  const [nx, ny] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
  const out = (p: Point): Point => [p[0] + nx * off, p[1] + ny * off];
  const [p, q, r, s] = [place(a), place(b), place(out(a)), place(out(b))];
  const angle = Math.atan2(s[1] - r[1], s[0] - r[0]);
  const tick = ([x, y]: Point): Art => { const t = angle + Math.PI / 4; const [dx, dy] = [Math.cos(t) * size * 0.45, Math.sin(t) * size * 0.45]; return { k: 'poly', open: true, pts: [[x - dx, y - dy], [x + dx, y + dy]], stroke: ink.dim, w: size * 0.12 }; };
  const upright = Math.abs(Math.cos(angle)) < 0.4;
  return [
    { k: 'poly', open: true, pts: [p, r], stroke: ink.dim, w: size * 0.04 }, { k: 'poly', open: true, pts: [q, s], stroke: ink.dim, w: size * 0.04 },
    { k: 'poly', open: true, pts: [r, s], stroke: ink.dim, w: size * 0.07 }, tick(r), tick(s),
    { k: 'text', x: (r[0] + s[0]) / 2 - (upright ? size * 0.5 : 0), y: (r[1] + s[1]) / 2 - (upright ? 0 : size * 0.5), s: say(long), size, anchor: 'middle', turn: upright, fill: ink.dim },
  ];
}
