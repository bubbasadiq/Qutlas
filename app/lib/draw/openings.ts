// The biggest ball that could pass through a gate, guard or railing, seen from the front. Found by filling a grid, so it is right however the bars were moved.
import { cornersOf, scaled, plus, type Drawing } from './models.ts';

export function widestOpening(drawing: Drawing): { d: number; x: number; y: number } | null {
  const all = drawing.solids.flatMap(cornersOf);
  if (!all.length) return null;
  const x0 = Math.min(...all.map((p) => p[0]));
  const y0 = Math.min(...all.map((p) => p[1]));
  const [W, H] = drawing.span;
  const step = Math.max(4, Math.max(W, H) / 700);
  const w = Math.ceil(W / step);
  const h = Math.ceil(H / step);
  const full = new Uint8Array(w * h);
  for (const { at, u, v, w: deep, face, inner } of drawing.solids) {
    const U = scaled(u, 1 / Math.hypot(...u));
    const V = scaled(v, 1 / Math.hypot(...v));
    // A shape facing us is filled from its outline, anything else from its shadow.
    const loops = Math.abs(deep[2]) > 0.99 * Math.hypot(...deep) ? [face ?? [[0, 0], [Math.hypot(...u), 0], [Math.hypot(...u), Math.hypot(...v)], [0, Math.hypot(...v)]] as [number, number][], ...(inner ?? [])].map((loop) => loop.map(([x, y]) => plus(at, plus(scaled(U, x), scaled(V, y))))) : [hull(cornersOf({ at, u, v, w: deep, face } as Parameters<typeof cornersOf>[0]).map((p) => [p[0], p[1]]))];
    const ys = loops.flat().map((p) => p[1]);
    for (let j = Math.max(0, Math.floor((Math.min(...ys) - y0) / step)); j < Math.min(h, Math.ceil((Math.max(...ys) - y0) / step)); j += 1) {
      const y = y0 + (j + 0.5) * step;
      const hits: number[] = [];
      for (const loop of loops) loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length]; if (a[1] > y !== b[1] > y) hits.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])); });
      hits.sort((a, b) => a - b);
      for (let k = 0; k + 1 < hits.length; k += 2) for (let i = Math.max(0, Math.round((hits[k] - x0) / step)); i < Math.min(w, Math.round((hits[k + 1] - x0) / step)); i += 1) full[j * w + i] = 1;
    }
  }
  // Space joined to the outside is not an opening in it.
  const work: number[] = [];
  const seep = (i: number) => { if (!full[i]) { full[i] = 2; work.push(i); } };
  for (let i = 0; i < w; i += 1) { seep(i); seep((h - 1) * w + i); }
  for (let j = 0; j < h; j += 1) { seep(j * w); seep(j * w + w - 1); }
  while (work.length) { const i = work.pop()!; const x = i % w; if (x > 0) seep(i - 1); if (x < w - 1) seep(i + 1); if (i >= w) seep(i - w); if (i < w * (h - 1)) seep(i + w); }
  // Distance from every open spot to the nearest steel (Felzenszwalb and Huttenlocher).
  const far = 1e9;
  const field = Float64Array.from(full, (n) => (n ? 0 : far));
  const pass = (n: number, get: (i: number) => number, set: (i: number, value: number) => void) => {
    const f = Array.from({ length: n }, (_, i) => get(i));
    const v = [0];
    const z = [-far, far];
    for (let q = 1; q < n; q += 1) {
      let s = 0;
      for (;;) { const p = v[v.length - 1]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); if (s > z[v.length - 1] || v.length === 1) break; v.pop(); z.pop(); }
      if (s <= z[v.length - 1]) { v[v.length - 1] = q; } else { z[v.length] = s; v.push(q); }
      z[v.length] = far;
    }
    let k = 0;
    for (let q = 0; q < n; q += 1) { while (z[k + 1] < q) k += 1; set(q, (q - v[k]) ** 2 + f[v[k]]); }
  };
  for (let i = 0; i < w; i += 1) pass(h, (j) => field[j * w + i], (j, value) => { field[j * w + i] = value; });
  for (let j = 0; j < h; j += 1) pass(w, (i) => field[j * w + i], (i, value) => { field[j * w + i] = value; });
  let best = 0;
  for (let i = 1; i < field.length; i += 1) if (field[i] > field[best]) best = i;
  if (field[best] <= 0 || field[best] >= far / 2) return null;
  return { d: Math.round((2 * Math.sqrt(field[best]) - 1) * step), x: x0 + ((best % w) + 0.5) * step, y: y0 + (Math.floor(best / w) + 0.5) * step };
}

function hull(points: [number, number][]) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: [number, number][]) => { const out: [number, number][] = []; for (const p of list) { while (out.length > 1) { const [a, b] = [out[out.length - 2], out[out.length - 1]]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; out.pop(); } out.push(p); } return out.slice(0, -1); };
  return [...half(sorted), ...half(sorted.reverse())];
}
