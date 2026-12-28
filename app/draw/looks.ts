// What each material and finish looks like in 3D. The patterns are drawn here, so there is nothing to download.
import type * as Three from 'three';
import type { Look } from '../lib/draw/more';
import type { Solid } from '../lib/draw/solid';
import { isMetal, isTimber, stuff } from '../lib/draw/stuff';

const SIDE = 512;
type Kind = 'grain' | 'ply' | 'speck' | 'vein' | 'brush' | 'spangle' | 'chequer' | 'rust' | 'fine';
const across: Record<Kind, number> = { grain: 420, ply: 700, speck: 260, vein: 900, brush: 160, spangle: 220, chequer: 90, rust: 340, fine: 120 }; // mm that one tile covers
// The same pattern every time, so a picture taken twice is the same picture.
function dice(seed: number) { let n = seed; return () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; }
const shade = (pen: CanvasRenderingContext2D, value: number, alpha: number) => { const n = Math.max(0, Math.min(255, Math.round(value))); pen.fillStyle = pen.strokeStyle = `rgba(${n},${n},${n},${alpha})`; };

// Each is grey on white, so the material's own colour shows through it.
function pattern(kind: Kind): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const pen = canvas.getContext('2d')!;
  const roll = dice(kind.length * 7919 + kind.charCodeAt(0) * 131);
  pen.fillStyle = kind === 'chequer' ? '#808080' : '#ffffff';
  pen.fillRect(0, 0, SIDE, SIDE);
  const wrap = (draw: (dx: number, dy: number) => void, r: number, x: number, y: number) => { for (const dx of x < r ? [0, SIDE] : x > SIDE - r ? [0, -SIDE] : [0]) for (const dy of y < r ? [0, SIDE] : y > SIDE - r ? [0, -SIDE] : [0]) draw(dx, dy); }; // so tiles meet without a seam
  if (kind === 'grain' || kind === 'ply') { // runs along x
    for (let i = 0; i < (kind === 'grain' ? 150 : 90); i += 1) {
      const y = roll() * SIDE;
      const swing = 2 + roll() * 9;
      const phase = roll() * 6.28;
      const turns = 1 + Math.floor(roll() * 2);
      shade(pen, roll() < 0.25 ? 40 : 120, 0.05 + roll() * 0.16);
      pen.lineWidth = 0.6 + roll() * (roll() < 0.12 ? 9 : 2);
      wrap((_, dy) => { pen.beginPath(); for (let x = 0; x <= SIDE; x += 8) pen.lineTo(x, y + dy + Math.sin((x / SIDE) * 6.283 * turns + phase) * swing); pen.stroke(); }, 14, SIDE / 2, y);
    }
    for (let i = 0; i < 900; i += 1) { shade(pen, 50, 0.1); pen.fillRect(roll() * SIDE, roll() * SIDE, 5 + roll() * 16, 0.8); }
  } else if (kind === 'speck') for (let i = 0; i < 9000; i += 1) { const r = 0.6 + roll() * 2.6; const [x, y] = [roll() * SIDE, roll() * SIDE]; const pale = roll() < 0.4; shade(pen, pale ? 255 : 20, 0.25 + roll() * 0.4); pen.beginPath(); pen.ellipse(x, y, r, r * (0.5 + roll()), roll() * 3, 0, 7); pen.fill(); }
  else if (kind === 'vein') for (let i = 0; i < 26; i += 1) { let [x, y] = [roll() * SIDE, roll() * SIDE]; let way = 0.6 + roll() * 0.7; shade(pen, 90, 0.06 + roll() * 0.18); pen.lineWidth = 0.6 + roll() * 3.4; const path: [number, number][] = [[x, y]]; for (let k = 0; k < 40; k += 1) { way += (roll() - 0.5) * 0.7; x += Math.cos(way) * 14; y += Math.sin(way) * 14; path.push([x, y]); } for (const dx of [-SIDE, 0, SIDE]) for (const dy of [-SIDE, 0, SIDE]) { pen.beginPath(); path.forEach(([a, b]) => pen.lineTo(a + dx, b + dy)); pen.stroke(); } }
  else if (kind === 'brush') for (let i = 0; i < 2600; i += 1) { shade(pen, roll() < 0.5 ? 255 : 90, 0.05 + roll() * 0.14); const [x, y, long] = [roll() * SIDE, roll() * SIDE, 60 + roll() * 300]; pen.fillRect(x, y, long, 1); pen.fillRect(x - SIDE, y, long, 1); }
  else if (kind === 'spangle') for (let i = 0; i < 520; i += 1) { const [x, y, r] = [roll() * SIDE, roll() * SIDE, 14 + roll() * 30]; const turn = roll() * 6; const n = 5 + Math.floor(roll() * 3); shade(pen, 130 + roll() * 125, 0.34); wrap((dx, dy) => { pen.beginPath(); for (let k = 0; k < n; k += 1) pen.lineTo(x + dx + Math.cos(turn + (k * 6.283) / n) * r, y + dy + Math.sin(turn + (k * 6.283) / n) * r * 0.8); pen.fill(); }, r, x, y); }
  else if (kind === 'chequer') { pen.fillStyle = '#ffffff'; const step = SIDE / 4; for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) { const [x, y] = [(i + 0.5) * step, (j + 0.5) * step]; pen.beginPath(); pen.ellipse(x, y, step * 0.42, step * 0.1, (i + j) % 2 ? Math.PI / 4 : -Math.PI / 4, 0, 7); pen.fill(); } }
  else if (kind === 'rust') for (let i = 0; i < 2400; i += 1) { const r = 1 + roll() ** 4 * 46; const [x, y] = [roll() * SIDE, roll() * SIDE]; shade(pen, roll() < 0.6 ? 70 : 255, 0.04 + roll() * 0.12); wrap((dx, dy) => { pen.beginPath(); pen.ellipse(x + dx, y + dy, r, r * (0.6 + roll() * 0.4), 1, 0, 7); pen.fill(); }, r, x, y); }
  else for (let i = 0; i < 12000; i += 1) { shade(pen, roll() < 0.5 ? 60 : 255, 0.06); pen.fillRect(roll() * SIDE, roll() * SIDE, 1.5, 1.5); }
  return canvas;
}

// From calm to working too hard. Blue through amber to red, so it reads without telling red from green.
const heats: [number, string][] = [[0, '#dfe6ee'], [0.25, '#9db8d9'], [0.5, '#6f86c4'], [0.75, '#f2c14e'], [1, '#e8871e'], [1.2, '#b3261e']];
// The colour for how hard a place works, between the two nearest marks on the scale.
export const heatAt = (use: number): [string, string, number] => { const step = Math.max(0, Math.min(1.2, use)); const at = heats.findIndex(([n]) => n >= step); const [[a, from], [b, to]] = at < 1 ? [heats[0], heats[0]] : [heats[at - 1], heats[at]]; return [from, to, b > a ? (step - a) / (b - a) : 0]; };
export type Looks = { heat: (use: number | null) => Three.Material; of: (solid: Solid, lit: boolean, plain: boolean) => Three.Material; all: () => Three.Material[]; stop: () => void };
// Materials made once for each look and kept.
export function looksFor(THREE: typeof Three): Looks {
  const made = new Map<string, Three.Material>();
  const tiles = new Map<Kind, Three.Texture>();
  const tile = (kind: Kind) => { let one = tiles.get(kind); if (!one) { one = new THREE.CanvasTexture(pattern(kind)); one.wrapS = one.wrapT = THREE.RepeatWrapping; one.anisotropy = 8; one.repeat.setScalar(1 / across[kind]); if (kind !== 'chequer') one.colorSpace = THREE.SRGBColorSpace; tiles.set(kind, one); } return one; };
  const build = (id: Solid['material'], look: Look | undefined, plain: boolean): Three.Material => {
    if (id === 'panel') return new THREE.MeshStandardMaterial({ color: '#23265e', metalness: 0.2, roughness: 0.2 });
    const facts = stuff[id].look;
    if (id === 'glass' || id === 'acrylic') return new THREE.MeshPhysicalMaterial({ color: look?.c ?? facts.color, metalness: 0, roughness: facts.roughness, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 });
    const f = look?.f ?? 'raw';
    const base = { color: facts.color, metalness: facts.metalness, roughness: facts.roughness } as Three.MeshPhysicalMaterialParameters;
    let kind: Kind | undefined = isTimber(id) ? 'grain' : id === 'plywood' ? 'ply' : id === 'granite' || id === 'quartz' ? 'speck' : id === 'marble' ? 'vein' : id === 'mdf' || id === 'wood' ? 'fine' : undefined;
    if (f === 'painted') { const gloss = look!.gloss ?? 0.5; Object.assign(base, { color: look!.c, metalness: 0, roughness: 0.78 - gloss * 0.6, clearcoat: gloss > 0.6 ? 0.7 : 0, clearcoatRoughness: 0.12 }); kind = undefined; }
    else if (f === 'anodised') Object.assign(base, { color: look!.c, metalness: 0.75, roughness: 0.38 });
    else if (f === 'galvanised') { Object.assign(base, { color: '#c5cdd2', metalness: 0.72, roughness: 0.42 }); kind = 'spangle'; }
    else if (f === 'brushed') { Object.assign(base, { metalness: 0.88, roughness: 0.36 }); kind = 'brush'; }
    else if (f === 'polished') Object.assign(base, isMetal(id) ? { color: id === 'steel' ? '#d6dbdf' : facts.color, metalness: 1, roughness: 0.06 } : { roughness: 0.16, clearcoat: 0.8, clearcoatRoughness: 0.08 });
    else if (f === 'rusted') { Object.assign(base, { color: '#a2542b', metalness: 0.05, roughness: 0.95 }); kind = 'rust'; }
    else if (f === 'stained') Object.assign(base, { color: look!.c, roughness: 0.5 });
    else if (f === 'varnished') Object.assign(base, { roughness: 0.32, clearcoat: 0.65, clearcoatRoughness: 0.15 });
    const material = new THREE.MeshPhysicalMaterial(base);
    if (!plain && kind) material.map = tile(kind);
    if (!plain && id === 'chequer') { material.bumpMap = tile('chequer'); material.bumpScale = 3; }
    return material;
  };
    return {
    of: (solid, chosen, plain) => { const key = JSON.stringify([solid.material, solid.look, plain, chosen]); let one = made.get(key); if (!one) { one = build(solid.material, solid.look, plain); if (chosen) { const glow = one as Three.MeshStandardMaterial; glow.emissive = new THREE.Color('#ffa400'); glow.emissiveIntensity = 0.32; } made.set(key, one); } return one; },
    heat: (use) => {
      const step = use === null ? -1 : Math.round(Math.max(0, Math.min(1.2, use)) * 20) / 20;
      const key = `heat${step}`;
      let one = made.get(key);
      if (!one) {
        const [from, to, share] = heatAt(step);
        one = new THREE.MeshStandardMaterial({ color: step < 0 ? '#eef0f3' : new THREE.Color(from).lerp(new THREE.Color(to), share), metalness: 0, roughness: 0.75 });
        made.set(key, one);
      }
      return one;
    },
    all: () => [...made.values()],
    stop: () => { for (const one of [...made.values(), ...tiles.values()]) one.dispose(); },
  };
}

// Lays the pattern on each side of a piece in millimetres, running along its length.
export function dress(THREE: typeof Three, shape: Three.BufferGeometry, solid: Solid): Three.BufferGeometry {
  const flat = shape.index ? shape.toNonIndexed() : shape;
  if (flat !== shape) shape.dispose();
  const spots = flat.getAttribute('position');
  const ways = [solid.u, solid.v, solid.w].map(([x, y, z]) => new THREE.Vector3(x, y, -z));
  const long = ways.map((one) => one.length());
  const order = [0, 1, 2].sort((a, b) => long[b] - long[a]); // the grain runs along the longest side
  const [L, M, N] = order.map((i) => ways[i].clone().normalize());
  const at = new THREE.Vector3(solid.at[0], solid.at[1], -solid.at[2]);
  const uv = new Float32Array(spots.count * 2);
  const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < spots.count; i += 3) {
    a.fromBufferAttribute(spots, i); b.fromBufferAttribute(spots, i + 1); c.fromBufferAttribute(spots, i + 2);
    n.subVectors(b, a).cross(c.clone().sub(a)).normalize();
    const [l, m, k] = [Math.abs(n.dot(L)), Math.abs(n.dot(M)), Math.abs(n.dot(N))];
    const [U, V] = l > m && l > k ? [M, N] : m > k ? [L, N] : [L, M];
    [a, b, c].forEach((p, j) => { p.sub(at); uv[(i + j) * 2] = p.dot(U); uv[(i + j) * 2 + 1] = p.dot(V); });
  }
  flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return flat;
}
// Soft across the small steps of a curve, sharp at real corners.
export function smooth(THREE: typeof Three, shape: Three.BufferGeometry): Three.BufferGeometry {
  const spots = shape.getAttribute('position');
  if (spots.count > 60000) return shape;
  const faces: Three.Vector3[] = [];
  const around = new Map<string, number[]>();
  const key = (i: number) => `${Math.round(spots.getX(i) * 50)},${Math.round(spots.getY(i) * 50)},${Math.round(spots.getZ(i) * 50)}`;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < spots.count; i += 3) { a.fromBufferAttribute(spots, i); b.fromBufferAttribute(spots, i + 1); c.fromBufferAttribute(spots, i + 2); faces.push(new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a))); }
  const units = faces.map((one) => one.clone().normalize());
  for (let i = 0; i < spots.count; i += 1) { const k = key(i); const list = around.get(k); if (list) list.push(Math.floor(i / 3)); else around.set(k, [Math.floor(i / 3)]); }
  const normals = new Float32Array(spots.count * 3);
  const sum = new THREE.Vector3();
  for (let i = 0; i < spots.count; i += 1) { const own = Math.floor(i / 3); sum.set(0, 0, 0); for (const f of around.get(key(i))!) if (units[f].dot(units[own]) > 0.88) sum.add(faces[f]); if (!sum.lengthSq()) sum.copy(units[own]); sum.normalize().toArray(normals, i * 3); }
  shape.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return shape;
}

// The same shape in small pieces, each corner coloured by how hard the metal works nearest to it. spots: x, y, z as the drawing measures.
export function warmed(THREE: typeof Three, shape: Three.BufferGeometry, spots: number[], use: number[]): Three.BufferGeometry {
  const from = shape.index ? shape.toNonIndexed() : shape;
  const old = from.getAttribute('position');
  const size = new THREE.Box3().setFromBufferAttribute(old as Three.BufferAttribute).getSize(new THREE.Vector3()).length();
  // A layer of something bigger is coloured no finer than the whole of it.
  const ends = [0, 1, 2].map((k) => { let [a, b] = [Infinity, -Infinity]; for (let i = k; i < spots.length; i += 3) { a = Math.min(a, spots[i]); b = Math.max(b, spots[i]); } return Math.max(0, b - a); });
  const whole = Math.hypot(...ends) || size;
  const most = Math.max(size, whole) / 70;
  const out: number[] = [];
  type P = [number, number, number];
  const far = (a: P, b: P) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  // Always the longest side is halved, and at its middle, so triangles that share a side still meet along it.
  const split = (a: P, b: P, c: P) => {
    const [ab, bc, ca] = [far(a, b), far(b, c), far(c, a)];
    const long = Math.max(ab, bc, ca);
    if (long <= most * most || out.length > 900000) { out.push(...a, ...b, ...c); return; }
    const mid = (p: P, q: P): P => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
    if (long === ab) { const m = mid(a, b); split(a, m, c); split(m, b, c); } else if (long === bc) { const m = mid(b, c); split(a, b, m); split(a, m, c); } else { const m = mid(c, a); split(a, b, m); split(m, b, c); }
  };
  for (let i = 0; i + 2 < old.count; i += 3) { const [a, b, c] = [0, 1, 2].map((k): P => [old.getX(i + k), old.getY(i + k), old.getZ(i + k)]); split(a, b, c); }
  if (from !== shape) from.dispose();
  // Kept in boxes, so that finding the nearest does not mean looking at them all.
  const cell = Math.max(most * 2, (whole / Math.sqrt(use.length || 1)) * 1.5, 0.1); // about as far apart as the places are
  const boxes = new Map<string, number[]>();
  const key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  use.forEach((_, i) => { const at = key(spots[i * 3], spots[i * 3 + 1], -spots[i * 3 + 2]); const list = boxes.get(at); if (list) list.push(i); else boxes.set(at, [i]); });
  const known = new Map<string, P>();
  const [one, two] = [new THREE.Color(), new THREE.Color()];
  const colourAt = (x: number, y: number, z: number): P => {
    const name = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
    const found = known.get(name);
    if (found) return found;
    let near: [number, number][] = [];
    const [cx, cy, cz] = [x, y, z].map((n) => Math.floor(n / cell));
    for (let r = 1; r <= 12 && near.length < 3; r += r < 3 ? 1 : 3) { near = []; for (let i = -r; i <= r; i += 1) for (let j = -r; j <= r; j += 1) for (let k = -r; k <= r; k += 1) for (const n of boxes.get(`${cx + i},${cy + j},${cz + k}`) ?? []) near.push([(spots[n * 3] - x) ** 2 + (spots[n * 3 + 1] - y) ** 2 + (spots[n * 3 + 2] + z) ** 2, use[n]]); }
    near.sort((a, b) => a[0] - b[0]);
    let [sum, all] = [0, 0];
    for (const [d, n] of near.slice(0, 4)) { const w = 1 / (d + 0.01); sum += n * w; all += w; }
    const [a, b, share] = heatAt(all ? sum / all : 0);
    const mixed = one.set(a).lerp(two.set(b), share);
    const made: P = [mixed.r, mixed.g, mixed.b];
    known.set(name, made);
    return made;
  };
  const colours = new Float32Array(out.length);
  for (let i = 0; i < out.length; i += 3) colours.set(colourAt(out[i], out[i + 1], out[i + 2]), i);
  const made = new THREE.BufferGeometry();
  made.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  made.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  made.computeVertexNormals();
  return made;
}
