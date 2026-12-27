import { boxOf, type Loop } from '../lib/draw/shapes';
import { nodesOf, simpler, type Node } from '../lib/draw/outline';
import type { Opened } from '../lib/draw/dxf';

const inMm = (text: string | null) => { const [, n, unit] = /^([\d.]+)\s*(mm|cm|in|pt|px)?$/.exec(text?.trim() ?? '') ?? []; return n ? Number(n) * ({ mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, px: 25.4 / 96 }[unit ?? 'px'] ?? 1) : null; };
// The closed shapes in a vector picture (SVG), full size where the file says how big it is. The browser itself walks along the lines.
export function fromSvg(text: string): Opened | null {
  const file = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = file.documentElement;
  if (root.nodeName !== 'svg') return null;
  const tags = 'path,rect,circle,ellipse,polygon';
  const box = (root.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
  const wide = inMm(root.getAttribute('width'));
  const scale = wide && box.length === 4 && box[2] > 0 ? wide / box[2] : 25.4 / 96;
  // Only plain outlines are copied over, so nothing in the file can run or load.
  const space = 'http://www.w3.org/2000/svg';
  const stage = document.createElementNS(space, 'svg');
  stage.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden';
  document.body.append(stage);
  const loops: Loop[] = [];
  try {
    for (const one of [...root.querySelectorAll(tags)].slice(0, 400)) {
      if (one.closest('defs,clipPath,mask,symbol,pattern')) continue;
      const copy = document.createElementNS(space, one.nodeName) as SVGGeometryElement;
      for (const name of ['d', 'x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'points']) { const value = one.getAttribute(name); if (value !== null) copy.setAttribute(name, value); }
      let place: SVGGraphicsElement = copy;
      for (let up: Element | null = one; up && up !== root.parentElement; up = up.parentElement) { const move = up.getAttribute('transform'); if (!move) continue; const group = document.createElementNS(space, 'g'); group.setAttribute('transform', move); group.append(place); place = group; }
      stage.append(place);
      const long = copy.getTotalLength();
      if (!(long > 0) || loops.length > 180) continue;
      const matrix = copy.getCTM();
      const n = Math.min(4000, Math.max(60, Math.ceil(long / Math.max(0.2, 0.25 / scale))));
      let run: Loop = [];
      const runs = [run];
      let before: DOMPoint | null = null;
      for (let i = 0; i <= n; i += 1) { const raw = copy.getPointAtLength((long * i) / n); if (before && Math.hypot(raw.x - before.x, raw.y - before.y) > (long / n) * 2.5) { run = []; runs.push(run); } before = raw; const p = matrix ? raw.matrixTransform(matrix) : raw; run.push([p.x * scale, -p.y * scale]); }
      for (const each of runs) if (each.length > 4) { const [a, b] = [each[0], each[each.length - 1]]; const size = boxOf([each]); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < Math.max(size.w, size.h) * 0.05 + 0.5) loops.push(simpler(each.slice(0, -1), 0.03)); }
    }
  } finally { stage.remove(); }
  if (!loops.length) return null;
  const all = boxOf(loops);
  const path = loops.map((loop): Node[] => nodesOf(loop.map(([x, y]) => [x - all.x, y - all.y]), all.w, all.h));
  return { path, w: all.w, h: all.h, open: 0 };
}
