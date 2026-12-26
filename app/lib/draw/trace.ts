// Turns a picture of a shape or logo into lines a cutter can follow. Runs in the browser, the picture is never uploaded.
import type { Loop } from './shapes.ts';

export type Trace = { width: number; height: number; loops: Loop[]; parts: number }; // sizes in picture dots, y up from the bottom

const areaOf = (loop: Loop) => loop.reduce((sum, [x, y], i) => { const [a, b] = loop[(i + 1) % loop.length]; return sum + x * b - a * y; }, 0) / 2;
const inside = ([x, y]: [number, number], loop: Loop) => loop.reduce((hit, [ax, ay], i) => { const [bx, by] = loop[(i + 1) % loop.length]; return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !hit : hit; }, false);

// The brightness that best separates the shape from its background (Otsu's method).
function threshold(light: Float32Array) {
  const counts = new Array<number>(256).fill(0);
  for (const value of light) counts[Math.min(255, Math.max(0, Math.round(value)))] += 1;
  const total = light.length;
  const sum = counts.reduce((all, n, i) => all + n * i, 0);
  let below = 0;
  let belowSum = 0;
  let best = 128;
  let widest = -1;
  counts.forEach((n, i) => {
    below += n;
    belowSum += n * i;
    if (!below || below === total) return;
    const gap = belowSum / below - (sum - belowSum) / (total - below);
    const spread = below * (total - below) * gap * gap;
    if (spread > widest) { widest = spread; best = i + 0.5; }
  });
  return best;
}

// `pixels` is RGBA. Dark on light is the shape, unless `swap` says otherwise.
export function trace(pixels: Uint8ClampedArray, w: number, h: number, swap = false, off = 0.45): Trace {
  const light = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) { const a = pixels[i * 4 + 3] / 255; light[i] = (0.299 * pixels[i * 4] + 0.587 * pixels[i * 4 + 1] + 0.114 * pixels[i * 4 + 2]) * a + 255 * (1 - a); }
  const level = threshold(light);
  // How far each dot is into the shape. Outside the picture counts as background, so every line closes.
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -60 : (swap ? -1 : 1) * (level - light[y * w + x]));
  const next = new Map<string, [string, number, number][]>();
  const join = (from: string, to: string, x: number, y: number) => { const list = next.get(from); if (list) list.push([to, x, y]); else next.set(from, [[to, x, y]]); };
  for (let y = -1; y < h; y += 1) for (let x = -1; x < w; x += 1) {
    const a = at(x, y); const b = at(x + 1, y); const c = at(x + 1, y + 1); const d = at(x, y + 1);
    const kind = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (c > 0 ? 2 : 0) | (d > 0 ? 1 : 0);
    if (kind === 0 || kind === 15) continue;
    const cut = (p: number, q: number) => p / (p - q);
    const top = [`h${x},${y}`, x + cut(a, b), y] as const;
    const right = [`v${x + 1},${y}`, x + 1, y + cut(b, c)] as const;
    const low = [`h${x},${y + 1}`, x + cut(d, c), y + 1] as const;
    const left = [`v${x},${y}`, x, y + cut(a, d)] as const;
    const line = (from: typeof top | typeof right, to: typeof top | typeof right) => join(from[0], to[0], from[1], from[2]);
    // The shape is always kept on the same side of the line.
    const lines: Record<number, [typeof top | typeof right, typeof top | typeof right][]> = {
      1: [[low, left]], 2: [[right, low]], 3: [[right, left]], 4: [[top, right]], 5: [[top, left], [low, right]], 6: [[top, low]], 7: [[top, left]],
      8: [[left, top]], 9: [[low, top]], 10: [[left, low], [right, top]], 11: [[right, top]], 12: [[left, right]], 13: [[low, right]], 14: [[left, low]],
    };
    for (const [from, to] of lines[kind]) line(from, to);
  }
  const raw: Loop[] = [];
  for (const start of next.keys()) {
    const loop: Loop = [];
    let key = start;
    for (;;) { const step = next.get(key)?.pop(); if (!step) break; loop.push([step[1], step[2]]); key = step[0]; }
    if (loop.length > 5) raw.push(loop);
  }
  const smallest = w * h * 0.00015;
  const kept = raw.filter((loop) => Math.abs(areaOf(loop)) > smallest).map((loop) => simpler(loop, off)).filter((loop) => loop.length > 2);
  if (!kept.length) return { width: 0, height: 0, loops: [], parts: 0 };
  const xs = kept.flatMap((loop) => loop.map((p) => p[0]));
  const ys = kept.flatMap((loop) => loop.map((p) => p[1]));
  const [x0, x1, y0, y1] = [xs, xs, ys, ys].map((list, i) => list.reduce((a, b) => (i % 2 ? Math.max(a, b) : Math.min(a, b))));
  const loops = kept.map((loop) => loop.map(([x, y]): [number, number] => [x - x0, y1 - y]));
  const parts = loops.filter((loop, i) => loops.filter((other, j) => i !== j && inside(loop[0], other)).length % 2 === 0).length;
  return { width: x1 - x0, height: y1 - y0, loops, parts };
}

// Drops points that sit on a straight run (Ramer, Douglas and Peucker).
function simpler(loop: Loop, off: number): Loop {
  const far = loop.reduce((best, p, i) => (Math.hypot(p[0] - loop[0][0], p[1] - loop[0][1]) > Math.hypot(loop[best][0] - loop[0][0], loop[best][1] - loop[0][1]) ? i : best), 0);
  const keep = new Set([0, far]);
  const points = [...loop, loop[0]];
  const work: [number, number][] = [[0, far], [far, loop.length]];
  while (work.length) {
    const [a, b] = work.pop()!;
    const [ax, ay] = points[a];
    const [bx, by] = points[b];
    const length = Math.hypot(bx - ax, by - ay) || 1;
    let worst = off;
    let at = -1;
    for (let i = a + 1; i < b; i += 1) { const d = Math.abs((bx - ax) * (ay - points[i][1]) - (ax - points[i][0]) * (by - ay)) / length; if (d > worst) { worst = d; at = i; } }
    if (at > 0) { keep.add(at); work.push([a, at], [at, b]); }
  }
  return loop.filter((_, i) => keep.has(i));
}

// The cutting file, full size in millimetres.
export function traceFile({ loops, width }: Trace, wide: number) {
  const scale = wide / width;
  const n = (value: number) => Number((value * scale).toFixed(3));
  const out: (string | number)[] = [0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC', 0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, 1, 0, 'LAYER', 2, 'CUT', 70, 0, 62, 7, 6, 'CONTINUOUS', 0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES'];
  for (const loop of loops) {
    out.push(0, 'POLYLINE', 8, 'CUT', 66, 1, 10, 0, 20, 0, 30, 0, 70, 1);
    for (const [x, y] of loop) out.push(0, 'VERTEX', 8, 'CUT', 10, n(x), 20, n(y), 30, 0);
    out.push(0, 'SEQEND', 8, 'CUT');
  }
  out.push(0, 'ENDSEC', 0, 'EOF');
  return `${out.join('\r\n')}\r\n`;
}
