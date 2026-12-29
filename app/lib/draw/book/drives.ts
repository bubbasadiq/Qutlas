// Gears, pulleys, shafts and everything else that turns. The middle of each stands at the height of its own radius unless it has a stand.
import { bar, bolt, circle, cut, disc, even, form, range, rect, rolled, round, sheet, solid, spoked, turnedPart, type Axis, type Loop, type P, type Spot, type Thing } from './tools.ts';
import { recipe, type Recipe } from './recipe.ts';

const rad = Math.PI / 180;
const add = 'Gears and drives' as const;
// A true involute outline, 20 degree pressure angle. m: the module. Across the tips it is m x (n + 2).
export function gearLoop(n: number, m: number, turn = 0, inside = false): Loop {
  const [tip, root] = inside ? [m * (n / 2 + 1.2), m * (n / 2 - 0.95)] : [m * (n / 2 + 1), m * (n / 2 - 1.2)];
  const base = m * (n / 2) * Math.cos(20 * rad);
  const inv = (r: number) => { const a = Math.acos(Math.min(1, base / r)); return Math.tan(a) - a; };
  const half = (inside ? Math.PI / 2 + 0.06 : Math.PI / 2 - 0.06) / n + inv(m * (n / 2)); // a little play, so two of them turn freely
  const steps = n > 60 ? 3 : 5;
  const rs = range(steps).map((i) => Math.max(base, root) + ((tip - Math.max(base, root)) * i) / (steps - 1));
  return range(n).flatMap((i): Loop => {
    const mid = (i * 2 * Math.PI) / n + turn * rad;
    const at = (r: number, a: number): P => [r * Math.cos(mid + a), r * Math.sin(mid + a)];
    return [...(root < base ? [at(root, -half)] : []), ...rs.map((r) => at(r, -Math.max(0.004, half - inv(r)))), ...[...rs].reverse().map((r) => at(r, Math.max(0.004, half - inv(r)))), ...(root < base ? [at(root, half)] : [])];
  });
}
// A bore with a slot for a key, sized the usual way: a quarter of the shaft wide.
export function keyed(d: number, turn = 0): Loop {
  if (d < 12) return circle(d / 2);
  const [w, deep] = [Math.max(4, Math.round(d / 4)), d * 0.12];
  const a0 = Math.asin(w / d);
  const arc = range(41).map((i): P => { const a = Math.PI / 2 + a0 + ((2 * Math.PI - 2 * a0) * i) / 40; return [(d / 2) * Math.cos(a), (d / 2) * Math.sin(a)]; });
  const c = [Math.cos(turn * rad), Math.sin(turn * rad)];
  return ([...arc, [w / 2, d / 2 + deep], [-w / 2, d / 2 + deep]] as Loop).map(([x, y]): P => [x * c[0] - y * c[1], x * c[1] + y * c[0]]);
}
// Round holes that take weight out of a big wheel, between its hub and its rim.
const lightened = (hub: number, rim: number): Loop[] => { const room = rim - hub; if (room < 60) return []; const [d, r] = [room * 0.62, (hub + rim) / 2]; const n = Math.min(8, Math.max(3, Math.floor((2 * Math.PI * r) / (d * 1.45)))); return round(n, r, d, Math.PI / n); };
const gear = (as: string, axis: Axis, at: Spot, n: number, across: number, t: number, bore: number, turn = 0): Thing => { const m = across / (n + 2); return cut(as, axis, at, [gearLoop(n, m, turn), keyed(bore), ...lightened(bore * 0.9 + 12, across / 2 - m * 3.5)], t); };
// A grooved wheel for a V belt: an A belt sits in a groove about 13mm wide and 11 deep.
const vee = (as: string, axis: Axis, at: Spot, d: number, grooves: number, bore: number): Thing => { const pitch = 15; const w = grooves * pitch + 5; const r = d / 2; return turnedPart(as, axis, at, [[r, -w / 2], ...range(grooves).flatMap((i): Loop => { const mid = -w / 2 + 10 + i * pitch; return [[r, mid - 6.5], [r - 12, mid - 2.6], [r - 12, mid + 2.6], [r, mid + 6.5]]; }), [r, w / 2]], { bore }); };
const sprocketLoop = (n: number, pitch: number): Loop => { // for roller chain, after ISO 606
  const [R, roller] = [pitch / 2 / Math.sin(Math.PI / n), pitch * 0.625];
  const r = roller / 2 + 0.2;
  const tip = R + pitch * 0.32;
  return range(n).flatMap((i): Loop => {
    const seat = (i * 2 * Math.PI) / n;
    const [cx, cy] = [R * Math.cos(seat), R * Math.sin(seat)];
    const arc = range(9).map((k): P => { const a = seat + Math.PI + ((k - 4) / 4) * 62 * rad; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }).reverse();
    const next = seat + Math.PI / n;
    const w = pitch * 0.11;
    return [...arc, ...([-1, 1] as const).map((k): P => { const a = next + (k * w) / tip; return [tip * Math.cos(a), tip * Math.sin(a)]; })];
  });
};
const sprocket = (as: string, axis: Axis, at: Spot, n: number, pitch: number, t: number, bore: number) => { const R = pitch / 2 / Math.sin(Math.PI / n); return cut(as, axis, at, [sprocketLoop(n, pitch), keyed(bore), ...lightened(bore * 0.9 + 12, R - pitch)], t); };
// A bearing in a housing that bolts down. at: the middle of the shaft. up: how high that is above the bolts.
const pillow = (at: Spot, d: number, up: number, axis: 'x' | 'z' = 'x', as = 'Bearing block'): Thing => { const [w, t, R] = [d * 3 + 40, Math.max(16, d * 0.9), d * 0.95 + 6]; const base = Math.max(12, d * 0.4);
  const top = range(25).map((i): P => { const a = (i * Math.PI) / 24; return [R * Math.cos(a), R * Math.sin(a)]; });
  return cut(as, axis, at, [[[-w / 2, -up], [w / 2, -up], [w / 2, -up + base], [R, -up + base], ...top, [-R, -up + base], [-w / 2, -up + base]], circle(d / 2)], t); };
// How far round a gear has to be turned to sit in the teeth of another. way: the direction from the first to the second.
const meshed = (turn: number, n: number, way: number, next: number) => way + 180 - (0.5 - ((way - turn) * n) / 360) * (360 / next);

export const drives: Recipe[] = [
  recipe(add, 'gear', 'Gear', 'teeth #24 8-120, across 156 20-1200, thickness 20 5-150, bore 30 5-300', ({ teeth, across, thickness, bore }) => [gear('Gear', 'z', [across / 2, across / 2, thickness / 2], teeth, across, thickness, Math.min(bore, across * (1 - 5 / (teeth + 2)) - 16))]),
  recipe(add, 'gears', 'Pair of gears', 'first_teeth #18 8-80, second_teeth #36 8-120, module 5 1-20, thickness 20 13-100, bore 25 5-120', ({ first_teeth: a, second_teeth: b, module: m, thickness: t, bore }) => {
    const [A, B] = [m * (a + 2), m * (b + 2)]; const y = Math.max(A, B) / 2;
    return [gear('First gear', 'z', [A / 2, y, t / 2], a, A, t, bore), gear('Second gear', 'z', [A / 2 + (m * (a + b)) / 2, y, t / 2], b, B, t, bore, meshed(0, a, 0, b))];
  }),
  recipe(add, 'train', 'Gear train', 'first_teeth #16 8-60, middle_teeth #24 8-80, last_teeth #40 8-120, module 4 1-15, thickness 20 13-100, bore 20 5-100', ({ first_teeth: a, middle_teeth: b, last_teeth: c, module: m, thickness: t, bore }) => {
    const y = (m * (Math.max(a, b, c) + 2)) / 2; const x = (m * (a + 2)) / 2;
    const second = meshed(0, a, 0, b);
    return [gear('First gear', 'z', [x, y, t / 2], a, m * (a + 2), t, bore), gear('Middle gear', 'z', [x + (m * (a + b)) / 2, y, t / 2], b, m * (b + 2), t, bore, second), gear('Last gear', 'z', [x + (m * (a + 2 * b + c)) / 2, y, t / 2], c, m * (c + 2), t, bore, meshed(second, b, 0, c))];
  }),
  recipe(add, 'planetary', 'Planetary gears', 'sun_teeth #18 12-60, planet_teeth #15 10-60, module 4 1-10, thickness 20 13-80, bore 20 5-80', ({ sun_teeth: s, planet_teeth: p, module: m, thickness: t, bore }) => {
    const ring = s + 2 * p; const R = m * (ring / 2 + 1.2) + 14 + m * 2; const c: Spot = [R, R, t / 2];
    const n = [3, 4, 5, 6, 2].find((k) => (s + ring) % k === 0 && (p + 2) < (s + p) * Math.sin(Math.PI / k)) ?? 2; // only some numbers of planets go together
    return [gear('Sun gear', 'z', c, s, m * (s + 2), t, bore), cut('Ring gear', 'z', c, [circle(R), gearLoop(ring, m, p % 2 ? 0 : 180 / ring, true)], t),
      ...range(n).map((i) => { const a = (i * 360) / n; const r = (m * (s + p)) / 2; return gear('Planet gear', 'z', [c[0] + r * Math.cos(a * rad), c[1] + r * Math.sin(a * rad), c[2]], p, m * (p + 2), t, Math.min(bore, m * (p - 2.4) - 12), meshed(0, s, a, p)); })];
  }),
  recipe(add, 'ringgear', 'Ring gear', 'teeth #60 24-160, module 4 1-15, thickness 20 13-100, rim 20 8-120', ({ teeth, module: m, thickness: t, rim }) => { const R = m * (teeth / 2 + 1.2) + rim; return [cut('Ring gear', 'z', [R, R, t / 2], [circle(R), gearLoop(teeth, m, 0, true)], t)]; }),
  recipe(add, 'rackgear', 'Rack and pinion', 'teeth #18 10-60, module 5 1-15, length 500 100-3000, thickness 20 13-80, bore 25 5-120', ({ teeth, module: m, length, thickness: t, bore }) => {
    const n = Math.floor(length / (Math.PI * m)); const p = Math.PI * m; const base = m * 3 + 10; const s = Math.tan(20 * rad); const L = n * p;
    const teethUp = range(n).flatMap((i): Loop => { const x = (i + 0.5) * p; const w = p / 4 - 0.03 * m; return [[x - w - 1.2 * m * s, base - 1.2 * m], [x - w + m * s, base + m], [x + w - m * s, base + m], [x + w + 1.2 * m * s, base - 1.2 * m]]; });
    const mid = (Math.floor(n / 2) + 0.5) * p;
    return [cut('Rack', 'z', [0, 0, t / 2], [[[0, 0], [L, 0], [L, base - 1.2 * m], ...teethUp.reverse(), [0, base - 1.2 * m]]], t), gear('Pinion', 'z', [mid, base + (m * teeth) / 2, t / 2], teeth, m * (teeth + 2), t, bore, -90 + 180 / teeth)];
  }),
  recipe(add, 'sprocket', 'Sprocket', 'teeth #20 9-80, pitch 12.7 6-51, thickness 6 3-30, bore 25 5-200', ({ teeth, pitch, thickness: t, bore }) => { const R = pitch / 2 / Math.sin(Math.PI / teeth) + pitch * 0.4; return [sprocket('Sprocket', 'z', [R, R, t / 2], teeth, pitch, t, bore)]; }),
  recipe(add, 'ratchet', 'Ratchet and pawl', 'teeth #18 8-60, across 160 40-600, thickness 10 3-40, bore 25 5-150', ({ teeth: n, across, thickness: t, bore }) => {
    const [R, r] = [across / 2, across / 2 - (across / n) * 0.75]; const pin = Math.max(t * 1.1, across * 0.06);
    const loop = range(n).flatMap((i): Loop => { const [a, b] = [(i * 2 * Math.PI) / n, ((i + 0.96) * 2 * Math.PI) / n]; return [[r * Math.cos(a), r * Math.sin(a)], [R * Math.cos(b), R * Math.sin(b)]]; });
    const q = pin / 2 + t + 1; const y = across + q * 0.7; const L = across * 0.42;
    return [cut('Ratchet wheel', 'z', [R, R, t / 2], [loop, keyed(bore)], t), cut('Pawl', 'z', [R + L, y, t / 2], [[[q, -q], [q, q], [-L * 0.3, q], [-L * 0.8, -q * 0.3], [-L * 0.74, -q], [-L * 0.45, -q * 0.6], [-q * 1.2, -q]], circle(pin / 2, 0, 0, 32)], t), disc('Back plate', 'z', [R, R, -4], across + 0.6 * pin, 8, { bore }), sheet('Pawl arm', [R + L - q, R + L + q], [R, y + q], [-16, -8])];
  }),
  recipe(add, 'pulley', 'Pulley', 'across 150 50-1000, grooves #1 1-6, bore 25 8-150', ({ across, grooves, bore }) => { const w = grooves * 15 + 5; return [vee('Pulley', 'z', [across / 2, across / 2, w / 2], across, grooves, Math.min(bore, across - 40))]; }),
  recipe(add, 'flatpulley', 'Flat belt pulley', 'across 200 40-1200, width 80 20-500, bore 30 8-150', ({ across: d, width: w, bore }) => [turnedPart('Pulley', 'z', [d / 2, d / 2, 0], [[d / 2 - w * 0.012, 0], [d / 2, w / 2], [d / 2 - w * 0.012, w]], { bore: Math.min(bore, d - 20) })]),
  recipe(add, 'sheave', 'Rope wheel', 'across 160 40-800, rope 12 4-40, bore 25 8-120', ({ across, rope: s, bore }) => { const d = Math.max(across, s * 6 + 20); const w = s * 2.2; const r = d / 2; return [turnedPart('Rope wheel', 'z', [r, r, 0], [[r, 0], [r, s * 0.35], ...range(9).map((i): P => { const a = Math.PI - (i * Math.PI) / 8; return [r - s * 0.95 - Math.sin(a) * s * 0.55, w / 2 + Math.cos(a) * s * 0.55]; }), [r, w - s * 0.35], [r, w]], { bore: Math.min(bore, d - s * 4 - 10) })]; }),
  recipe(add, 'pulleys', 'Belt drive', 'small 80 50-400, large 200 60-800, apart 400 100-2000, grooves #1 1-4, bore 25 8-100', ({ small: a, large: b, apart, grooves, bore }) => {
    const L = Math.max(apart, (a + b) / 2 + 30); const y = 40 + Math.max(a, b) / 2; const [x1, x2] = [Math.max(a, 120) / 2 + 20, Math.max(a, 120) / 2 + 20 + L]; const W = x2 + Math.max(b, 120) / 2 + 20;
    const stand = (x: number) => sheet('Upright', [x - 45, x + 45], [10, y + 45], [0, 10]);
    return [sheet('Base', [0, W], [0, 10], [0, 160]), stand(x1), stand(x2), solid('Shaft', 'z', [x1, y, 10 + 60], bore, 120), solid('Shaft', 'z', [x2, y, 10 + 60], bore, 120), vee('Small pulley', 'z', [x1, y, 80], a, grooves, bore), vee('Large pulley', 'z', [x2, y, 80], b, grooves, bore)];
  }),
  recipe(add, 'flywheel', 'Flywheel', 'across 400 80-1500, rim 60 15-300, thickness 40 13-200, bore 40 8-200, spokes #6 3-12', ({ across: D, rim, thickness: t, bore, spokes: n }) => {
    const [R, r, hub] = [D / 2, D / 2 - Math.min(rim, D * 0.25), bore * 0.95 + 14]; const arm = Math.max(12, D * 0.06);
    const gaps = r - hub > 24 ? range(n).map((i): Loop => { const [a0, a1] = [(i * 2 * Math.PI) / n, ((i + 1) * 2 * Math.PI) / n]; const at = (q: number, k: 0 | 1) => { const off = Math.asin(Math.min(0.9, arm / 2 / q)); return k ? a1 - off : a0 + off; }; const arc = (q: number, back: boolean) => { const [p, s] = [at(q, 0), at(q, 1)]; const list = range(10).map((k): P => { const a = p + ((s - p) * k) / 9; return [q * Math.cos(a), q * Math.sin(a)]; }); return back ? list.reverse() : list; }; const rin = Math.max(hub + 4, (arm / 2 / Math.sin(Math.PI / n)) * 1.12); return [...arc(r, false), ...arc(rin, true)]; }) : [];
    return [cut('Flywheel', 'z', [R, R, t / 2], [circle(R), keyed(bore), ...gaps], t)];
  }),
  recipe(add, 'shaft2', 'Stepped shaft', 'length 400 40-3000, across 50 10-300, end_across 35 6-280, end_length 80 10-1000', ({ length: L, across: d, end_across: e, end_length: l }) => { const s = Math.min(l, L * 0.45); const q = Math.min(e, d - 1); return [turnedPart('Shaft', 'x', [0, d / 2, 0], [[q / 2 - 1.5, 0], [q / 2, 1.5], [q / 2, s], [d / 2 - 1.5, s], [d / 2, s + 1.5], [d / 2, L - s - 1.5], [d / 2 - 1.5, L - s], [q / 2, L - s], [q / 2, L - 1.5], [q / 2 - 1.5, L]])]; }),
  recipe(add, 'axle', 'Axle with wheels', 'wheels #2 2-8, wheel_across 300 50-1500, wheel_width 60 13-400, track 800 100-4000, shaft 40 8-200', ({ wheels: n, wheel_across: D, wheel_width: w, track, shaft: d }) => {
    const L = track + w + 80; const y = D / 2;
    return [solid('Axle', 'x', [L / 2, y, 0], d, L), ...even(40 + w / 2, L - 40 - w / 2, n).flatMap((x) => [disc('Wheel', 'x', [x, y, 0], D, w, { bore: d, holes: D > d * 5 ? round(6, (D / 2 + d) / 2, (D / 2 - d) * 0.5) : [] })])];
  }),
  recipe(add, 'crankshaft', 'Crankshaft', 'throws #2 1-6, stroke 80 20-400, journal 45 12-200, length 420 120-3000', ({ throws: n, stroke, journal: j, length }) => {
    const e = stroke / 2; const web = Math.max(13, j * 0.35); const L = Math.max(length, 2.4 * j + n * (2 * web + j * 1.4)); const pin = j * 0.85; const R = e + j * 0.95; const y = R + 2; const end = j * 1.2;
    const cell = (L - 2 * end) / n; const pinLong = cell * 0.42; const main = cell - pinLong - 2 * web;
    let x = 0; const out: Thing[] = []; const put = (as: string, d: number, long: number, dy = 0, dz = 0) => { out.push(solid(as, 'x', [x + long / 2, y + dy, dz], d, long)); x += long; };
    put('End journal', j, end + main / 2);
    range(n).forEach((i) => { const a = (i * 360) / n; const [dy, dz] = [e * Math.cos(a * rad), e * Math.sin(a * rad)];
      const side = (): Thing => { const u: P = [dz / e, dy / e]; const q: P = [-u[1], u[0]]; const r1 = pin * 0.8; const r2 = j * 0.95; const s = (k: number, along: number, r: number): P => [u[0] * (along + r * Math.sin(k)) + q[0] * r * Math.cos(k), u[1] * (along + r * Math.sin(k)) + q[1] * r * Math.cos(k)]; const loop = [...range(17).map((k) => s((k * Math.PI) / 16, e, r1)), ...range(17).map((k) => s(Math.PI + (k * Math.PI) / 16, 0, r2))]; const one = cut('Web', 'x', [x + web / 2, y, 0], [loop], web); x += web; return one; };
      out.push(side()); put('Crank pin', pin, pinLong, dy, dz); out.push(side()); if (i < n - 1) put('Journal', j, main); });
    put('End journal', j, end + main / 2);
    return out;
  }),
  recipe(add, 'conrod', 'Connecting rod', 'length 180 50-1000, big_end 50 10-300, small_end 25 6-200, thickness 20 6-100', ({ length: L, big_end, small_end, thickness: t }) => {
    const a = Math.min(big_end, L * 0.6); const b = Math.min(small_end, a * 0.95);
    const [R, r] = [a * 0.72 + 4, b * 0.8 + 4]; const w = r * 0.62; const p = Math.asin(w / R); const q = Math.asin(w / r);
    const loop: Loop = [...range(33).map((i): P => { const k = p + ((2 * Math.PI - 2 * p) * i) / 32; return [R * Math.cos(k), R * Math.sin(k)]; }), ...range(33).map((i): P => { const k = Math.PI + q + ((2 * Math.PI - 2 * q) * i) / 32; return [L + r * Math.cos(k), r * Math.sin(k)]; })];
    return [cut('Connecting rod', 'z', [R, R, t / 2], [loop, circle(a / 2), circle(b / 2, L)], t)];
  }),
  recipe(add, 'piston', 'Piston', 'across 80 20-400, height 90 20-400, pin 20 5-120', ({ across: d, height: h, pin }) => { const r = d / 2; const g = d * 0.035 + 0.5; const top = (n: number) => h - d * 0.08 - n * g * 2.4; return [turnedPart('Piston', 'y', [r, 0, r], [[r, 0], ...[2, 1, 0].flatMap((n): Loop => [[r, top(n) - g], [r - g * 1.4, top(n) - g], [r - g * 1.4, top(n)], [r, top(n)]]), [r, h - 1], [r - 1, h]], { m: 'aluminium' }), { type: 'shape', shape: 'circle', view: 'front', x: r, y: h * 0.4, z: r, w: pin, h: pin, t: 5, cut: true, thru: 'all', as: '' } as Thing]; }, { made: { steel: 'aluminium' } }),
  recipe(add, 'cam', 'Cam', 'across 80 20-500, lift 20 2-200, thickness 20 3-100, bore 25 5-150', ({ across: d, lift, thickness: t, bore }) => { const r = d / 2; const nose = r * 0.45; const c = r + lift - nose; const a = Math.acos((r - nose) / c); const loop: Loop = [...range(41).map((i): P => { const k = Math.PI / 2 + a + ((2 * Math.PI - 2 * a) * i) / 40; return [r * Math.cos(k), r * Math.sin(k)]; }), ...range(17).map((i): P => { const k = Math.PI / 2 - a + (2 * a * i) / 16; return [nose * Math.cos(k), c + nose * Math.sin(k)]; })]; return [cut('Cam', 'z', [r, r, t / 2], [loop, keyed(Math.min(bore, d - 16), 180)], t)]; }),
  recipe(add, 'eccentric', 'Eccentric', 'across 100 20-600, throw 15 1-150, thickness 20 3-100, bore 25 5-150', ({ across: d, throw: e, thickness: t, bore }) => { const off = Math.min(e, d / 2 - bore / 2 - 8); return [cut('Eccentric', 'z', [d / 2, d / 2, t / 2], [circle(d / 2), keyed(bore).map(([x, y]): P => [x, y - off])], t)]; }),
  recipe(add, 'camshaft', 'Camshaft', 'cams #4 1-16, length 400 80-2000, shaft 30 8-150, lift 10 2-80', ({ cams: n, length: L, shaft: d, lift }) => { const r = d * 0.75; const nose = r * 0.45; const c = r + lift - nose; const a = Math.acos(Math.min(0.98, (r - nose) / c)); const y = r + lift; const t = Math.max(13, Math.min(30, (L / n) * 0.35)); return [solid('Shaft', 'x', [L / 2, y, 0], d, L), ...even(L * 0.12 + t / 2, L * 0.88 - t / 2, n).map((x, i) => { const turn = (i * 360) / n; const loop: Loop = [...range(33).map((k): P => { const q = Math.PI / 2 + a + ((2 * Math.PI - 2 * a) * k) / 32; return [r * Math.cos(q), r * Math.sin(q)]; }), ...range(13).map((k): P => { const q = Math.PI / 2 - a + (2 * a * k) / 12; return [nose * Math.cos(q), c + nose * Math.sin(q)]; })].map(([p, q]): P => [p * Math.cos(turn * rad) - q * Math.sin(turn * rad), p * Math.sin(turn * rad) + q * Math.cos(turn * rad)]); return cut('Cam', 'x', [x, y, 0], [loop, circle(d / 2)], t); })]; }),
  recipe(add, 'coupling', 'Shaft coupling', 'across 120 40-600, shaft 30 8-200, length 100 40-600, bolts #4 3-12, bolt_hole 11 5-40', ({ across: D, shaft: d, length: L, bolts, bolt_hole: b }) => {
    const r = D / 2; const hub = d * 0.8 + 6; const f = Math.max(13, L * 0.14); const ring = Math.max(hub + b, (r + hub) / 2);
    const half = (x: number, way: 1 | -1): Thing[] => [disc('Flange', 'x', [x + (way * f) / 2, r, 0], D, f, { bore: d, holes: round(bolts, ring, b, Math.PI / bolts) }), disc('Hub', 'x', [x + way * (f + (L / 2 - f) / 2), r, 0], hub * 2, L / 2 - f, { bore: d })];
    return [...half(L / 2, -1), ...half(L / 2, 1), ...range(bolts).map((i) => { const a = Math.PI / bolts + (i * 2 * Math.PI) / bolts; return bolt('x', [L / 2, r + ring * Math.sin(a), ring * Math.cos(a)], Math.round(b * 0.9), 2 * f); })];
  }),
  recipe(add, 'hub', 'Hub with a flange', 'across 140 40-600, height 60 15-400, bore 30 5-300, bolts #5 3-12, bolt_hole 11 4-40, flange 15 13-60', ({ across: D, height, bore: d, bolts, bolt_hole: b, flange: f }) => { const h = Math.max(height, f + 10); const hub = d * 0.8 + 8; const ring = Math.max(hub + b, (D / 2 + hub) / 2); return [disc('Flange', 'y', [D / 2, f / 2, D / 2], D, f, { bore: d, holes: round(bolts, ring, b) }), disc('Hub', 'y', [D / 2, f + (h - f) / 2, D / 2], hub * 2, h - f, { bore: d })]; }),
  recipe(add, 'pipeflange', 'Pipe flange', 'pipe 60 15-600, across 165 50-1200, thickness 12 5-60, bolts #4 3-24, bolt_hole 18 6-50, length 150 40-3000', ({ pipe, across: D, thickness: t, bolts, bolt_hole: b, length: L }) => { const ring = (D / 2 + pipe / 2) / 2 + b * 0.06; return [disc('Flange', 'y', [D / 2, t / 2, D / 2], D, t, { bore: pipe + 1, holes: round(bolts, ring, b, Math.PI / bolts) }), rolled('Pipe', 'y', [D / 2, L / 2 + t, D / 2], pipe - 6, L, 3)]; }),
  recipe(add, 'bush', 'Bush', 'across 40 6-300, bore 25 3-280, length 50 5-500', ({ across: D, bore, length: L }) => [turnedPart('Bush', 'y', [D / 2, 0, D / 2], [[D / 2 - 0.8, 0], [D / 2, 0.8], [D / 2, L - 0.8], [D / 2 - 0.8, L]], { bore: Math.min(bore, D - 3), m: 'brass' })]),
  recipe(add, 'flangebush', 'Flanged bush', 'across 40 8-300, bore 25 3-280, length 50 8-500, flange_across 60 12-400, flange 6 2-60', ({ across: D, bore, length: L, flange_across: F, flange: f }) => [turnedPart('Bush', 'y', [F / 2, 0, F / 2], [[F / 2, 0], [F / 2, f], [D / 2, f], [D / 2, L - 0.8], [D / 2 - 0.8, L]], { bore: Math.min(bore, D - 3), m: 'brass' })]),
  recipe(add, 'collar', 'Shaft collar', 'across 50 45-300, bore 25 3-250, width 15 14-100, screw 6.8 5-14', ({ across: D, bore, width: w, screw }) => [form('Collar', 'spin', [D / 2, w / 2, D / 2], { p: { deg: 360, w: D, h: w, bore: Math.min(bore, D - 10) }, loops: [[[0, 0], [1, 0], [1, 1], [0, 1]]] }), { type: 'shape', shape: 'circle', view: 'front', x: D / 2, y: w / 2, z: (D - Math.min(bore, D - 10)) / 4, w: Math.min(screw, w * 0.55), h: Math.min(screw, w * 0.55), t: (D - Math.min(bore, D - 10)) / 2 + 2, cut: true, as: '' } as Thing]),
  recipe(add, 'pillow', 'Bearing block', 'shaft 30 8-150, height 60 25-300, width 160 70-600, thickness 32 13-150, bolt_hole 13 12-40', ({ shaft: d, height: up, width, thickness: t, bolt_hole: b }) => { const R = d * 0.75 + 14; const w = Math.max(width, 2 * R + 5 * b); const deep = Math.max(t + 20, 4 * b); return [
    cut('Base', 'y', [w / 2, 6, deep / 2], [rect(-w / 2, -deep / 2, w, deep), circle(b / 2, -w / 2 + b * 1.3 + 6), circle(b / 2, w / 2 - b * 1.3 - 6)], 12),
    cut('Housing', 'z', [w / 2, Math.max(up, R * 0.6 + 12), deep / 2], [[[-R, 12 - Math.max(up, R * 0.6 + 12)], [R, 12 - Math.max(up, R * 0.6 + 12)], ...range(25).map((i): P => { const a = (i * Math.PI) / 24; return [R * Math.cos(a), R * Math.sin(a)]; })], circle(d * 0.62 + 6)], t),
    disc('Bush', 'z', [w / 2, Math.max(up, R * 0.6 + 12), deep / 2], d * 1.24 + 12, t, { bore: d, m: 'brass' })]; }),
  recipe(add, 'drive', 'Shaft with parts', 'length 800 150-4000, shaft 35 10-150, gears #1 0-4, pulleys #1 0-4, sprockets #0 0-4, flywheels #0 0-2, couplings #0 0-2, across 180 60-900', ({ length: L, shaft: d, gears, pulleys, sprockets, flywheels, couplings, across: D }) => {
    const y = Math.max(D / 2 + 20, d * 2 + 20); const t = Math.max(16, d * 0.9);
    const parts = [...range(gears).map(() => 'gear'), ...range(pulleys).map(() => 'pulley'), ...range(sprockets).map(() => 'sprocket'), ...range(flywheels).map(() => 'flywheel')];
    const ends = [couplings > 0 ? 90 : 30, couplings > 1 ? 90 : 30]; const [x0, x1] = [ends[0] + t / 2, L - ends[1] - t / 2];
    const n = Math.max(20, Math.round(D / 6) - 2);
    return [solid('Shaft', 'x', [L / 2, y, 0], d, L), pillow([x0, y, 0], d, y), pillow([x1, y, 0], d, y),
      ...parts.map((one, i) => { const x = x0 + ((x1 - x0) * (i + 1)) / (parts.length + 1); return one === 'gear' ? gear('Gear', 'x', [x, y, 0], n, D, 20, d) : one === 'pulley' ? vee('Pulley', 'x', [x, y, 0], D * 0.8, 1, d) : one === 'sprocket' ? sprocket('Sprocket', 'x', [x, y, 0], Math.max(12, Math.round((D * 0.7 * Math.PI) / 15.875)), 15.875, 8, d) : disc('Flywheel', 'x', [x, y, 0], D, 40, { bore: d }); }),
      ...range(couplings).map((i) => disc('Coupling half', 'x', [i ? L - 15 : 15, y, 0], d * 2.6 + 30, 30, { bore: d }))];
  }),
  recipe(add, 'roller', 'Roller', 'across 89 30-600, length 500 60-3000, shaft 20 8-100, shaft_out 60 10-400', ({ across: D, length: L, shaft: d, shaft_out: e }) => [rolled('Tube', 'x', [e + L / 2, D / 2, 0], D - 6, L, 3), ...[e + 10, e + L - 10].map((x) => disc('End disc', 'x', [x, D / 2, 0], D - 6.4, 8, { bore: d })), solid('Shaft', 'x', [e + L / 2, D / 2, 0], d, L + 2 * e)]),
  recipe(add, 'winch', 'Hand winch', 'drum 120 110-500, width 300 100-1500, shaft 25 20-80, crank 250 80-500', ({ drum: D, width: W, shaft: d, crank }) => {
    const [F, t] = [D * 1.7, 10]; const y = F / 2 + 40; const [a, b] = [30, 30 + t + W]; const end = b + t + 60; // the two side plates, and where the shaft stops
    return [sheet('Base', [0, b + t + 30], [0, 10], [-Math.max(F / 2, d / 2 + 44), Math.max(F / 2, d / 2 + 44)]), ...[a, b].map((x) => cut('Side plate', 'x', [x + t / 2, y, 0], [[[-Math.max(F * 0.4, d / 2 + 34), 10 - y], [Math.max(F * 0.4, d / 2 + 34), 10 - y], [d / 2 + 30, d / 2 + 26], [-d / 2 - 30, d / 2 + 26]], circle(d / 2)], t)),
      rolled('Drum', 'x', [a + t + W / 2, y, 0], D - 6, W - 40, 3), ...[a + t + 15, b - 15].map((x) => disc('Drum end', 'x', [x, y, 0], F, 10, { bore: d })), solid('Shaft', 'x', [(a - 20 + end) / 2, y, 0], d, end - a + 20),
      cut('Crank', 'x', [end - 6, y, 0], [[...range(17).map((i): P => { const q = Math.PI / 2 + (i * Math.PI) / 16; return [(d / 2 + 14) * Math.cos(q), (d / 2 + 14) * Math.sin(q)]; }), ...range(17).map((i): P => { const q = -Math.PI / 2 + (i * Math.PI) / 16; return [crank + 16 * Math.cos(q), 16 * Math.sin(q)]; })], circle(d / 2)], 12), solid('Handle', 'x', [end + 60, y, crank], 20, 120)]; }),
  recipe(add, 'handwheel', 'Handwheel', 'across 250 80-900, spokes #4 3-8, hub 45 20-200, bore 20 5-150', ({ across: D, spokes: n, hub, bore }) => { const s = D > 220 ? 'rod-20' : 'rod-12'; const a = s === 'rod-20' ? 20 : 12; const R = D / 2; return [form('Rim', 'ring', [R, R, 0], { section: s, p: { d: D - a, deg: 360 } }), disc('Hub', 'z', [R, R, 0], hub, Math.max(26, a + 6), { bore: Math.min(bore, hub - 10) }), ...spoked(n, 0, [R, R, 0], (_, turn) => { const c: P = [-Math.sin(turn * rad), Math.cos(turn * rad)]; return bar('Spoke', 'rod-12', [R + c[0] * (hub / 2), R + c[1] * (hub / 2), 0], [R + c[0] * (R - a), R + c[1] * (R - a), 0]); })]; }),
  recipe(add, 'crankhandle', 'Crank handle', 'length 200 60-600, grip 100 40-250, bore 16 5-80, thickness 12 5-40', ({ length: L, grip, bore: d, thickness: t }) => { const [R, r] = [d * 0.9 + 6, 15]; return [cut('Arm', 'z', [R, R, t / 2], [[...range(17).map((i): P => { const a = Math.PI / 2 + (i * Math.PI) / 16; return [R * Math.cos(a), R * Math.sin(a)]; }), ...range(17).map((i): P => { const a = -Math.PI / 2 + (i * Math.PI) / 16; return [L + r * Math.cos(a), r * Math.sin(a)]; })], circle(d / 2, 0, 0, 32)], t), turnedPart('Grip', 'z', [R + L, R, t], [[9, 0], [12, grip * 0.35], [11, grip * 0.75], [13, grip - 6], [8, grip]], { m: 'hardwood' })]; }),
  recipe(add, 'auger', 'Auger', 'across 200 50-900, length 1200 200-5000, pitch 180 40-900, shaft 48.3 15-200, thickness 4 2-12', ({ across: D, length: L, pitch, shaft: d, thickness: t }) => { const lean = Math.atan(pitch / (Math.PI * D * 0.7)) / rad; const n = Math.max(1, Math.floor((L - 60) / pitch)); const y = D / 2; const bore = d / Math.cos(lean * rad) + 2; return [rolled('Pipe', 'x', [L / 2, y, 0], d - (d < 37 ? 4 : 6), L, d < 37 ? 2 : 3), ...range(n).map((i) => cut('Flight', 'x', [30 + pitch * (i + 0.5), y, 0], [circle(D / 2), circle(bore / 2)], t, { tilt: [0, Math.round(lean)] }))]; }, { start: true }),
  recipe(add, 'spring', 'Coil spring', 'across 60 10-600, turns #6 2-30, height 150 20-2000', ({ across: D, turns, height }) => { const w = [6, 8, 10, 12, 16, 20].filter((d) => D / 2 >= d * 5.2 && height / turns > d + 1).pop() ?? 6; const d = Math.max(D - w, w * 10); return [form('Spring', 'spiral', [D / 2, height / 2, D / 2], { section: `rod-${w}`, p: { d, rise: Math.max(w + 2, (height - w) / turns), turns } })]; }),
  recipe(add, 'lever', 'Lever', 'length 300 40-2000, width 40 15-200, thickness 10 3-60, pivot 13 4-60, end_hole 11 4-60', ({ length: L, width: w, thickness: t, pivot, end_hole: e }) => [cut('Lever', 'z', [w / 2, w / 2, t / 2], [[...range(17).map((i): P => { const a = Math.PI / 2 + (i * Math.PI) / 16; return [(w / 2) * Math.cos(a), (w / 2) * Math.sin(a)]; }), ...range(17).map((i): P => { const a = -Math.PI / 2 + (i * Math.PI) / 16; return [L - w + (w / 2) * Math.cos(a), (w / 2) * Math.sin(a)]; })], circle(Math.min(e, w - 2 * t - 1) / 2, 0, 0, 32), circle(Math.min(pivot, w - 2 * t - 1) / 2, (L - w) * 0.35, 0, 32), circle(Math.min(e, w - 2 * t - 1) / 2, L - w, 0, 32)], t)]),
  recipe(add, 'bevel', 'Bevel gear blank', 'across 150 30-600, small_across 90 15-500, height 45 10-300, bore 30 5-200', ({ across: D, small_across: d, height: h, bore }) => [turnedPart('Bevel blank', 'y', [D / 2, 0, D / 2], [[bore * 0.8 + 6, 0], [bore * 0.8 + 6, h * 0.3], [D / 2 - h * 0.12, h * 0.3], [D / 2, h * 0.4], [d / 2, h]], { bore })], { start: true }),
  recipe(add, 'worm', 'Worm and wheel', 'wheel_teeth #30 16-80, module 4 1-12, worm_across 40 15-150, worm_length 100 30-500, bore 25 5-120', ({ wheel_teeth: n, module: m, worm_across: w, worm_length: l, bore }) => { const D = m * (n + 2); const root = w - 4.4 * m; const p = Math.PI * m; const k = Math.floor(l / p); const y = D / 2; return [gear('Wheel', 'z', [D / 2, y, 0], n, D, Math.max(16, w * 0.6), bore), turnedPart('Worm', 'x', [D / 2 - l / 2 - 40, D - m + w / 2 + 0.3 * m, 0], [[root / 2, 0], [root / 2, 40], ...range(k).flatMap((i): Loop => { const x = 40 + (l - k * p) / 2 + p * (i + 0.5); return [[root / 2, x - p * 0.38], [w / 2, x - p * 0.13], [w / 2, x + p * 0.13], [root / 2, x + p * 0.38]]; }), [root / 2, l + 80]])]; }, { start: true }),
  recipe(add, 'universal', 'Universal joint', 'shaft 30 10-120, across 70 25-300, length 220 60-1200', ({ shaft: d, across: D, length }) => { const L = Math.max(length, D * 1.5 + 40); const t = Math.max(13, D * 0.2); const r = D / 2; const arm = D * 0.75; const y = r; const c = L / 2; const pin = D * 0.22; const yoke = (way: 1 | -1, up: boolean): Thing[] => { const x = c + way * (arm - t / 2); const o = (k: number): Spot => (up ? [c + (way * (arm - t)) / 2, y + k * (r - t / 2), 0] : [c + (way * (arm - t)) / 2, y, k * (r - t / 2)]); const lug = (k: number) => cut('Lug', up ? 'y' : 'z', up ? [c, o(k)[1], 0] : [c, y, o(k)[2]], [([[-way * pin * 1.1, -pin * 1.2], [way * (arm - t), -pin * 1.2], [way * (arm - t), pin * 1.2], [-way * pin * 1.1, pin * 1.2]] as Loop), circle(pin / 2, 0, 0, 32)], t); return [disc('Yoke disc', 'x', [x, y, 0], D, t), lug(1), lug(-1), solid('Shaft', 'x', [way > 0 ? (c + arm + L) / 2 : (c - arm) / 2, y, 0], d, L / 2 - arm)]; }; return [...yoke(-1, true), ...yoke(1, false), solid('Cross pin', 'y', [c, y, 0], pin, D), solid('Cross pin', 'z', [c, y, (r + pin / 2) / 2], pin, r - pin / 2), solid('Cross pin', 'z', [c, y, -(r + pin / 2) / 2], pin, r - pin / 2)]; }, { start: true }),
];
export { gear, pillow, vee, sprocket };
