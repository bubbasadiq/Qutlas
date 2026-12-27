import polygonClipping, { type Geom, type MultiPolygon } from 'polygon-clipping';

// Joining and cutting outlines. The library can trip over edges that almost touch, so a hundredth of a millimetre is given and it tries again.
const nudged = (shape: Geom, step: number, off: number): Geom => (shape as unknown[]).map(function move(part): unknown { return Array.isArray(part) && typeof part[0] === 'number' ? (part as number[]).map((n) => Math.round((n + off) / step) * step) : (part as unknown[]).map(move); }) as Geom;
export function combine(way: 'union' | 'difference' | 'xor' | 'intersection', first: Geom, ...rest: Geom[]): MultiPolygon {
  let fault: unknown;
  for (let go = 0; go < 6; go += 1) {
    try { return go ? polygonClipping[way](nudged(first, 0.001 * go, 0), ...rest.map((shape, i) => nudged(shape, 0.001 * go, 0.0013 * go * ((i % 3) + 1)))) : polygonClipping[way](first, ...rest); } catch (error) { fault = error; }
  }
  // Last try: one at a time instead of all together.
  if (rest.length > 1) return rest.reduce<MultiPolygon>((sum, shape) => combine(way, sum, shape), combine(way, first, rest[0]));
  throw fault;
}
