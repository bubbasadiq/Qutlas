// The extra pages of a drawing: cut through, close up, welds, steps to put it together, and patterns to print full size.
import { ink, pictureArt, plainView, type Art, type Point, type View } from './art.ts';
import { flatPieces } from './files.ts';
import { dimArt, PAGE, wrap } from './paper.ts';
import { saddle } from './forms.ts';
import type { Cross } from './kernel.ts';
import type { Drawing, Piece } from './job.ts';
import type { Dim, More } from './more.ts';
import { combine } from './combine.ts';

const text = (x: number, y: number, s: string, size: number, more: Partial<Extract<Art, { k: 'text' }>> = {}): Art => ({ k: 'text', x, y, s, size, ...more });
const { w: W, h: H, edge } = PAGE;
const bottom = H - edge - 16;
const mm = (n: number) => String(Math.round(n * 10) / 10);

const named = ['From the side, cut through the middle', 'From above, cut through the middle', 'From the front, cut through the middle'];
export function crossPages(crosses: { axis: 0 | 1 | 2; cross: Cross }[]): Art[][] {
  return crosses.filter(({ cross }) => cross.length).map(({ axis, cross }) => {
    const all = cross.flatMap((one) => one.loops.flat());
    const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])];
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const room = { x: edge + 14, y: edge + 26, w: W - edge * 2 - 20, h: bottom - edge - 32 };
    const scale = Math.min(room.w / (x1 - x0 || 1), room.h / (y1 - y0 || 1), 4);
    const place = ([x, y]: Point): Point => [room.x + (x - x0) * scale, room.y + (y1 - y) * scale];
    const page: Art[] = [text(edge, edge + 6, named[axis], 6, { bold: true })];
    for (const { loops } of cross) {
      page.push({ k: 'path', loops: loops.map((loop) => loop.map(place)), fill: '#ffffff', stroke: ink.line, w: 0.25 });
      page.push(...hatch(loops.map((loop) => loop.map(place)), 1.6));
    }
    page.push(...dimArt({ view: 'front', a: [x0, y1], b: [x1, y1], off: 7 / scale }, place, 3.4), ...dimArt({ view: 'front', a: [x0, y0], b: [x0, y1], off: 7 / scale }, place, 3.4));
    return page;
  });
}
// Slanting lines across cut metal, the way a workshop drawing shows it.
function hatch(loops: Point[][], gap: number): Art[] {
  const out: Art[] = [];
  const turned = loops.map((loop) => loop.map(([x, y]): Point => [(x + y) * Math.SQRT1_2, (y - x) * Math.SQRT1_2]));
  const ys = turned.flat().map((p) => p[1]);
  for (let y = Math.ceil(Math.min(...ys) / gap) * gap; y < Math.max(...ys) && out.length < 900; y += gap) {
    const hits = turned.flatMap((loop) => loop.flatMap(([ax, ay], i) => { const [bx, by] = loop[(i + 1) % loop.length]; return ay > y !== by > y ? [ax + ((y - ay) * (bx - ax)) / (by - ay)] : []; })).sort((a, b) => a - b);
    for (let i = 0; i + 1 < hits.length; i += 2) out.push({ k: 'poly', open: true, pts: [hits[i], hits[i + 1]].map((x): Point => [(x - y) * Math.SQRT1_2, (x + y) * Math.SQRT1_2]), stroke: ink.quiet, w: 0.08 });
  }
  return out;
}

export type Close = { view: View; x: number; y: number; r: number };
export function closePage(drawing: Drawing, list: Close[], dims: Dim[] = []): Art[][] {
  const pages: Art[][] = [];
  const box = (W - edge * 2 - 12) / 2;
  const tall = bottom - edge - 18;
  const half = Math.min(box, tall) / 2;
  list.forEach(({ view, x, y, r }, i) => {
    if (i % 2 === 0) pages.push([text(edge, edge + 6, 'Close up', 6, { bold: true })]);
    const page = pages[pages.length - 1];
    const [cx, cy] = [edge + half + (i % 2) * (box + 12), edge + 14 + half];
    const scale = half / r;
    const place = ([px, py]: Point): Point => [cx + (px - x) * scale, cy + (py + y) * scale]; // plainView has up as less
    const frame: Point[] = [[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]];
    for (const item of plainView(drawing, view)) {
      if (item.k !== 'poly') continue;
      const pts = item.pts.map(place);
      if (item.open) { const cut = clipLine(pts[0], pts[1], cx - half, cx + half, cy - half, cy + half); if (cut) page.push({ ...item, pts: cut, w: 0.25 }); continue; }
      const inside = pts.every(([a, b]) => Math.abs(a - cx) <= half && Math.abs(b - cy) <= half);
      if (inside) { page.push({ ...item, pts, w: 0.25 }); continue; }
      for (const [loop] of combine('intersection', [pts], [frame])) page.push({ k: 'poly', pts: loop as Point[], fill: item.fill });
      if (item.stroke !== item.fill) pts.forEach((p, k) => { const cut = clipLine(p, pts[(k + 1) % pts.length], cx - half, cx + half, cy - half, cy + half); if (cut) page.push({ k: 'poly', open: true, pts: cut, stroke: item.stroke, w: 0.25 }); });
    }
    for (const dim of dims) if (dim.view === view && [dim.a, dim.b].every(([a, b]) => Math.abs(a - x) < r && Math.abs(b - y) < r)) page.push(...dimArt(dim, ([a, b]) => place([a, -b]), 3.4));
    page.push({ k: 'poly', pts: frame, stroke: ink.dim, w: 0.3 }, text(cx - half, cy + half + 5, `${mm(r * 2)}mm across`, 3.2));
  });
  return pages;
}
function clipLine(a: Point, b: Point, x0: number, x1: number, y0: number, y1: number): Point[] | null {
  let [s, e] = [0, 1];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) { if (Math.abs(p) < 1e-9) { if (q < 0) return null; continue; } const t = q / p; if (p < 0) s = Math.max(s, t); else e = Math.min(e, t); }
  return s < e ? [[a[0] + dx * s, a[1] + dy * s], [a[0] + dx * e, a[1] + dy * e]] : null;
}

// Welds, notes on pieces, and the order to put it together in.
export function makingPages(drawing: Drawing, more: More): Art[][] {
  const labels = new Map(drawing.parts.map((part) => [part.id, part.label]));
  const pages: Art[][] = [];
  const joints = (drawing.joined ?? []).filter((one) => labels.has(one.a) && labels.has(one.b));
  if (joints.length) {
    let page: Art[] = [];
    let y = Infinity;
    const count = new Map<string, number>();
    for (const one of joints) { const key = `${labels.get(one.a)!} to ${labels.get(one.b)!.toLowerCase()}|${one.words}`; count.set(key, (count.get(key) ?? 0) + 1); }
    for (const [key, n] of count) {
      const [where, what] = key.split('|');
      const [left, right] = [wrap(where, 52), wrap(what, 66)];
      const tall = Math.max(left.length, right.length) * 4.6 + 2.9;
      if (y + tall > bottom) { page = [text(edge, edge + 6, 'Joints', 6, { bold: true })]; pages.push(page); y = edge + 14; }
      page.push({ k: 'poly', open: true, pts: [[edge, y], [W - edge, y]], stroke: '#ccd4db', w: 0.2 }, ...left.map((line, i) => text(edge, y + 5 + i * 4.6, line, 3.6)), ...right.map((line, i) => text(edge + 110, y + 5 + i * 4.6, line, 3.6)), text(W - edge, y + 5, String(n), 3.6, { anchor: 'end', bold: true }));
      y += tall;
    }
  }
  const steps = Object.values(more.steps ?? {}).sort((a, b) => a.at - b.at);
  const sofar = new Set<string>();
  const [cw, ch] = [(W - edge * 2 - 10) / 2, (bottom - edge - 12) / 2];
  steps.forEach((step, i) => {
    if (i % 4 === 0) pages.push([text(edge, edge + 6, 'Putting it together', 6, { bold: true })]);
    const page = pages[pages.length - 1];
    const [x, y] = [edge + (i % 2) * (cw + 10), edge + 12 + Math.floor((i % 4) / 2) * ch];
    for (const id of step.ids) sofar.add(id);
    const fresh = new Set(step.ids);
    const seen = drawing.solids.filter((solid) => solid.part && sofar.has(solid.part.replace(/\/(back|side|shelf)$/, ''))).map((solid) => (fresh.has(solid.part!.replace(/\/(back|side|shelf)$/, '')) ? { ...solid, look: { f: 'painted' as const, c: '#ffb52e' } } : solid));
    const names = [...new Set(step.ids.map((id) => labels.get(id)).filter(Boolean))].join(', ');
    page.push(text(x, y + 5, `${i + 1}.`, 5, { bold: true }), ...wrap(step.words || `Fit ${names.toLowerCase()}`, 62).slice(0, 3).map((line, k) => text(x + 9, y + 5 + k * 4.4, line, 3.6)), ...pictureArt({ ...drawing, solids: seen }, { x: x + 9, y: y + 17, w: cw - 14, h: ch - 22 }, 0.12));
  });
  return pages;
}

// Every flat piece and every shaped pipe end, full size over as many sheets as it takes, to stick together and mark round.
export function patternPages(pieces: Piece[]): Art[][] {
  const pages: Art[][] = [];
  const m = 10; // the margin a printer cannot reach
  const [pw, ph] = [W - 2 * m, H - 2 * m - 8];
  const tile = (name: string, w: number, h: number, art: (at: (p: Point) => Point) => Art[]) => {
    const [cols, rows] = [Math.ceil(w / pw), Math.ceil(h / ph)];
    if (cols * rows > 60) return;
    for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
      const at = ([x, y]: Point): Point => [m + x - c * pw, m + (h - y) - r * ph];
      const page: Art[] = art(at);
      // Off this sheet is off the paper, so what falls outside needs hiding, and the edges marking.
      const white = (x: number, y: number, ww: number, hh: number) => page.push({ k: 'poly', pts: [[x, y], [x + ww, y], [x + ww, y + hh], [x, y + hh]], fill: '#ffffff' });
      white(0, 0, W, m); white(0, m + ph, W, H - m - ph); white(0, 0, m, H); white(W - m, 0, m, H);
      page.push({ k: 'poly', pts: [[m, m], [m + pw, m], [m + pw, m + ph], [m, m + ph]], stroke: '#9aa5b1', w: 0.15 });
      page.push(text(m, H - m + 1, `${name}${cols * rows > 1 ? `, row ${r + 1} of ${rows}, sheet ${c + 1} of ${cols}` : ''}`, 3.4, { bold: true }), text(W - m - 104, H - m + 1, '100mm. Print at actual size and check this.', 2.8, { anchor: 'end' }), { k: 'poly', open: true, pts: [[W - m - 100, H - m], [W - m, H - m]], stroke: ink.line, w: 0.5 });
      pages.push(page);
    }
  };
  for (const piece of flatPieces(pieces)) {
    const { flat } = piece;
    const cross = 4;
    tile(`${piece.label.split(', ')[0]}, cut ${piece.quantity}`, flat.width, flat.height, (at) => [
      { k: 'path', loops: (flat.loops ?? [flat.outline]).map((loop) => loop.map(at)), stroke: ink.line, w: 0.3 },
      ...(flat.slits ?? []).map(([x1, y1, x2, y2]): Art => ({ k: 'poly', open: true, pts: [at([x1, y1]), at([x2, y2])], stroke: ink.line, w: 0.3 })),
      ...flat.bends.map(([x1, y1, x2, y2]): Art => ({ k: 'poly', open: true, dash: true, pts: [at([x1, y1]), at([x2, y2])], stroke: ink.dim, w: 0.3 })),
      ...flat.holes.flatMap((hole): Art[] => { const [x, y] = at([hole.x, hole.y]); return [{ k: 'circle', x, y, r: hole.d / 2, stroke: ink.line, w: 0.3 }, { k: 'poly', open: true, pts: [[x - cross, y], [x + cross, y]], stroke: ink.line, w: 0.2 }, { k: 'poly', open: true, pts: [[x, y - cross], [x, y + cross]], stroke: ink.line, w: 0.2 }]; }),
    ]);
  }
  const done = new Set<string>();
  for (const piece of pieces) for (const end of piece.ends ?? []) {
    const key = JSON.stringify(end);
    if (done.has(key)) continue;
    done.add(key);
    const { drop } = saddle(end.d, end.on, end.degrees);
    const round = Math.PI * end.d;
    const tall = Math.max(...drop) + 45;
    tile(`Pipe end, ${mm(end.d)} on ${mm(end.on)}mm, ${end.degrees} degrees. Wrap it round.`, round, tall, (at) => [
      { k: 'poly', pts: [at([0, 0]), at([round, 0]), ...drop.map((n, i): Point => at([round - (round * i) / (drop.length - 1), tall - n]))], stroke: ink.line, w: 0.3 },
      ...[0.25, 0.5, 0.75].map((k): Art => ({ k: 'poly', open: true, dash: true, pts: [at([round * k, 0]), at([round * k, tall])], stroke: ink.dim, w: 0.15 })),
    ]);
  }
  return pages;
}
