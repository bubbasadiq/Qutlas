// A 3D file engineers can open in any CAD program (STEP, ISO 10303-21). Each part is its own solid, full size in millimetres.
import { plainLoop, stretches, type Arc } from './arcs.ts';
import { carved, type Mesh } from './kernel.ts';
import { areaOf } from './shapes.ts';
import { ways, type Drawing, type Solid, type Vec } from './models.ts';

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const size = (a: Vec) => Math.hypot(...a);
const scaled = (a: Vec, by: number): Vec => [a[0] * by, a[1] * by, a[2] * by];
const plus = (...all: Vec[]): Vec => all.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0] as Vec);

export function stepFile(drawing: Drawing, name: string, date: Date) {
  const rows: string[] = [];
  const put = (body: string) => { rows.push(`#${rows.length + 1}=${body};`); return `#${rows.length}`; };
  const n = (value: number) => { const text = Number(value.toFixed(6)).toString(); return /[.e]/.test(text) ? text.replace('e', 'E') : `${text}.`; };
  const point = (p: Vec) => put(`CARTESIAN_POINT('',(${p.map(n).join(',')}))`);
  const way = (p: Vec) => put(`DIRECTION('',(${scaled(p, 1 / size(p)).map(n).join(',')}))`);
  const frame = (at: Vec, axis: Vec, ref: Vec) => put(`AXIS2_PLACEMENT_3D('',${point(at)},${way(axis)},${way(ref)})`);
  const vertex = (p: Vec) => put(`VERTEX_POINT('',${point(p)})`);
  const straight = (a: Vec, b: Vec, va: string, vb: string) => { const run = plus(b, scaled(a, -1)); return put(`EDGE_CURVE('',${va},${vb},${put(`LINE('',${point(a)},${put(`VECTOR('',${way(run)},${n(size(run))})`)})`)},.T.)`); };
  // Part of a circle, running anticlockwise about `axis`.
  const curve = (centre: Vec, axis: Vec, ref: Vec, r: number, va: string, vb: string) => put(`EDGE_CURVE('',${va},${vb},${put(`CIRCLE('',${frame(centre, axis, ref)},${n(r)})`)},.T.)`);
  const barrel = (centre: Vec, axis: Vec, ref: Vec, r: number) => put(`CYLINDRICAL_SURFACE('',${frame(centre, axis, ref)},${n(r)})`);
  const walk = (edge: string, forward: boolean) => put(`ORIENTED_EDGE('',*,*,${edge},${forward ? '.T.' : '.F.'})`);
  const loop = (edges: string[]) => put(`EDGE_LOOP('',(${edges.join(',')}))`);

  // A flat outline pushed through a depth, with square or round openings through it.
  const solidOf = (solid: Solid) => {
    // STEP measures depth coming towards you, ours goes away, so z is turned round.
    const turn = ([x, y, z]: Vec): Vec => [x, y, -z];
    let edges = [turn(solid.u), turn(solid.v), turn(solid.w)];
    if (solid.hollow) { const long = edges.map(size).indexOf(Math.max(...edges.map(size))); edges = [edges[(long + 1) % 3], edges[(long + 2) % 3], edges[long]]; }
    const [u, v, w] = edges;
    const U = scaled(u, 1 / size(u));
    const V = scaled(v, 1 / size(v));
    const at = turn(solid.at);
    const place = (x: number, y: number, top: boolean) => plus(at, scaled(U, x), scaled(V, y), top ? w : [0, 0, 0]);
    const a = size(u);
    const b = size(v);
    const up = dot(cross(u, v), w) > 0; // whether the outline runs anticlockwise seen from the top
    const wind = (list: [number, number][]) => (areaOf(list) > 0 === up ? list : [...list].reverse()); // either way round is let in
    const W = scaled(w, 1 / size(w));
    const faces: string[] = [];
    const lows: string[] = [];
    const tops: string[] = [];
    // The walls of one outline, flat ones and round ones. `inside` turns them to face into an opening.
    const walls = (outline: [number, number][], inside: boolean) => {
      const list = plainLoop(inside ? [...wind(outline)].reverse() : wind(outline));
      const parts = stretches(list);
      const low = parts.map(({ from }) => place(...list[from], false));
      const top = parts.map(({ from }) => place(...list[from], true));
      const vl = low.map(vertex);
      const vt = top.map(vertex);
      const next = (i: number) => (i + 1) % parts.length;
      const along = (arc: Arc, high: boolean, i: number, v: string[]) => curve(place(arc.x, arc.y, high), scaled(cross(U, V), Math.sign(arc.sweep)), U, arc.r, v[i], v[next(i)]);
      const el = parts.map(({ arc }, i) => (arc ? along(arc, false, i, vl) : straight(low[i], low[next(i)], vl[i], vl[next(i)])));
      const et = parts.map(({ arc }, i) => (arc ? along(arc, true, i, vt) : straight(top[i], top[next(i)], vt[i], vt[next(i)])));
      const es = low.map((p, i) => straight(p, top[i], vl[i], vt[i]));
      parts.forEach(({ arc }, i) => {
        const run = plus(low[next(i)], scaled(low[i], -1));
        const bound = put(`FACE_OUTER_BOUND('',${loop([walk(el[i], true), walk(es[next(i)], true), walk(et[i], false), walk(es[i], false)])},.T.)`);
        // A curve that bulges out has the metal on its middle's side.
        faces.push(put(arc ? `ADVANCED_FACE('',(${bound}),${barrel(place(arc.x, arc.y, false), W, U, arc.r)},${arc.sweep > 0 === up ? '.T.' : '.F.'})` : `ADVANCED_FACE('',(${bound}),${put(`PLANE('',${frame(low[i], cross(run, W), run)})`)},.T.)`));
      });
      lows.push(loop([...el].reverse().map((edge) => walk(edge, false))));
      tops.push(loop(et.map((edge) => walk(edge, true))));
    };
    walls(solid.face ?? [[0, 0], [a, 0], [a, b], [0, b]], false);
    const t = solid.hollow;
    if (t) walls([[t, t], [a - t, t], [a - t, b - t], [t, b - t]], true);
    for (const loop of solid.inner ?? []) walls(loop, true);
    for (const hole of solid.holes ?? []) {
      const r = hole.d / 2;
      const start = (top: boolean) => place(hole.x + r, hole.y, top);
      const ring = (top: boolean, v0: string) => put(`EDGE_CURVE('',${v0},${v0},${put(`CIRCLE('',${frame(place(hole.x, hole.y, top), W, U)},${n(r)})`)},.T.)`);
      const v0 = vertex(start(false));
      const v1 = vertex(start(true));
      const low = ring(false, v0);
      const top = ring(true, v1);
      const seam = straight(start(false), start(true), v0, v1);
      const bound = put(`FACE_OUTER_BOUND('',${loop([walk(low, true), walk(seam, true), walk(top, false), walk(seam, false)])},.F.)`);
      faces.push(put(`ADVANCED_FACE('',(${bound}),${put(`CYLINDRICAL_SURFACE('',${frame(place(hole.x, hole.y, false), W, U)},${n(r)})`)},.F.)`));
      lows.push(loop([walk(low, true)]));
      tops.push(loop([walk(top, false)]));
    }
    const cap = (loops: string[], top: boolean) => faces.push(put(`ADVANCED_FACE('',(${loops.map((item, i) => put(`${i ? 'FACE_BOUND' : 'FACE_OUTER_BOUND'}('',${item},.T.)`)).join(',')}),${put(`PLANE('',${frame(place(0, 0, top), top ? W : scaled(W, -1), U)})`)},.T.)`));
    cap(lows, false);
    cap(tops, true);
    return put(`MANIFOLD_SOLID_BREP('${solid.label}',${put(`CLOSED_SHELL('',(${faces.join(',')}))`)})`);
  };

  // A piece with shapes cut through it, from the kernel. Triangles in one plane become one face with its openings, and round cuts become true curves again.
  const cutSolid = (solid: Solid, { points, triangles, faces }: Mesh) => {
    const unit = (i: number): Vec => [Number(i === 0), Number(i === 1), -Number(i === 2)];
    const barrels = (solid.bites ?? []).flatMap(({ view, loops }) => {
      const { across, up, into } = ways[view];
      const [A, B, C] = [unit(across), unit(up), unit(into)];
      return loops.flatMap((loop) => { const ring = plainLoop(loop); return stretches(ring).flatMap(({ from, arc }) => (arc ? [{ ...arc, A, B, C, start: Math.atan2(ring[from][1] - arc.y, ring[from][0] - arc.x)}] : [])); });
    });
    // Which flat face each triangle is in, then which round one that flat face is a slice of.
    const flats = new Map<number, number[]>();
    triangles.forEach((_, i) => { const found = flats.get(faces[i]); if (found) found.push(i); else flats.set(faces[i], [i]); });
    const home = triangles.map((_, i) => `f${faces[i]}`);
    const normalOf = (i: number) => { const [a, b, c] = triangles[i].map((k) => points[k]); return cross(plus(b, scaled(a, -1)), plus(c, scaled(a, -1))); };
    const sliceOf = (list: number[]) => {
      const N = normalOf(list.reduce((most, i) => (size(normalOf(i)) > size(normalOf(most)) ? i : most)));
      const all = [...new Set(list.flatMap((i) => triangles[i]))].map((i) => points[i]);
      return barrels.findIndex(({ x, y, r, sweep, A, B, C, start }) => {
        if (Math.abs(dot(N, C)) > 1e-4 * size(N) || !all.every((p) => Math.abs(Math.hypot(dot(p, A) - x, dot(p, B) - y) - r) < 0.004)) return false;
        const middle = scaled(all.reduce((sum, p) => plus(sum, p), [0, 0, 0] as Vec), 1 / all.length);
        const turn = (Math.atan2(dot(middle, B) - y, dot(middle, A) - x) - start) * Math.sign(sweep);
        return ((turn % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) < Math.abs(sweep);
      });
    };
    const key = (a: number, b: number) => `${a},${b}`;
    const owner = new Map<string, number>();
    triangles.forEach(([a, b, c], i) => { owner.set(key(a, b), i); owner.set(key(b, c), i); owner.set(key(c, a), i); });
    const slices = new Map([...flats].flatMap(([face, list]) => { const k = sliceOf(list); return k < 0 ? [] : [[face, k] as const]; }));
    // Slices side by side on the same curve are one round face, as long as its ends are square to it.
    const done = new Set<number>();
    const round = new Map<string, number>();
    for (const [face, k] of slices) {
      if (done.has(face)) continue;
      const group = new Set([face]);
      const work = [face];
      while (work.length) for (const i of flats.get(work.pop()!)!) { const [a, b, c] = triangles[i]; for (const [p, q] of [[a, b], [b, c], [c, a]]) { const other = faces[owner.get(key(q, p))!]; if (slices.get(other) === k && !group.has(other)) { group.add(other); work.push(other); } } }
      for (const one of group) done.add(one);
      const { C } = barrels[k];
      const square = [...group].every((one) => flats.get(one)!.every((i) => { const [a, b, c] = triangles[i]; return [[a, b], [b, c], [c, a]].every(([p, q]) => { if (group.has(faces[owner.get(key(q, p))!])) return true; const run = plus(points[q], scaled(points[p], -1)); const deep = Math.abs(dot(run, C)); return deep < 1e-4 || deep > size(run) - 1e-4; }); }));
      if (square) { const name = `r${face}`; round.set(name, k); for (const one of group) for (const i of flats.get(one)!) home[i] = name; }
    }
    const corners = new Map<number, string>();
    const corner = (i: number) => corners.get(i) ?? corners.set(i, vertex(points[i])).get(i)!;
    const edges = new Map<string, { id: string; first: number; second: number }>();
    const members = new Map<string, number[]>();
    home.forEach((name, i) => { const found = members.get(name); if (found) found.push(i); else members.set(name, [i]); });
    // A cut right across leaves separate lumps, and each is a solid of its own.
    const lumps = new Map<string, string[]>();
    const lumpOf = new Map<number, number>();
    triangles.forEach((_, seed) => { if (lumpOf.has(seed)) return; lumpOf.set(seed, seed); const work = [seed]; while (work.length) { const [a, b, c] = triangles[work.pop()!]; for (const next of [key(b, a), key(c, b), key(a, c)].map((one) => owner.get(one)!)) if (!lumpOf.has(next)) { lumpOf.set(next, seed); work.push(next); } } });
    for (const [name, list] of members) {
      const lump = String(lumpOf.get(list[0]));
      const out = lumps.get(lump) ?? lumps.set(lump, []).get(lump)!;
      const next = new Map<number, number[]>();
      for (const i of list) { const [a, b, c] = triangles[i]; for (const [p, q] of [[a, b], [b, c], [c, a]]) if (home[owner.get(key(q, p))!] !== name) next.set(p, [...(next.get(p) ?? []), q]); }
      const loops: number[][] = [];
      while (next.size) {
        const start = next.keys().next().value!;
        const ring: number[] = [];
        let at = start;
        do { ring.push(at); const onward = next.get(at); if (!onward) break; const to = onward.pop()!; if (!onward.length) next.delete(at); at = to; } while (at !== start);
        if (ring.length > 2) loops.push(ring);
      }
      if (!loops.length) continue;
      const area = (ring: number[]) => ring.reduce<Vec>((sum, i, j) => plus(sum, cross(points[i], points[ring[(j + 1) % ring.length]])), [0, 0, 0]);
      const k = round.get(name);
      const sorted = loops.map((ring) => ({ ring, by: area(ring) })).sort((p, q) => size(q.by) - size(p.by));
      const bounds = sorted.map(({ ring }, order) => {
        // Steps along the same curve, against the same neighbour, are one edge.
        const step = ring.map((a, i) => { const b = ring[(i + 1) % ring.length]; const beyond = home[owner.get(key(b, a))!]; const which = round.get(name) ?? round.get(beyond); const run = plus(points[b], scaled(points[a], -1)); return { beyond, on: which !== undefined && Math.abs(dot(run, barrels[which].C)) < 1e-4 ? which : -1 }; });
        const joins = (i: number) => { const [p, q] = [step[(i - 1 + ring.length) % ring.length], step[i % ring.length]]; return q.on >= 0 && p.on === q.on && p.beyond === q.beyond; };
        let first = 0;
        while (first < ring.length && joins(first)) first += 1;
        const walked: string[] = [];
        for (let i = first % ring.length, end = i + ring.length; i < end;) {
          let to = i + 1;
          while (to < end && joins(to)) to += 1;
          const at = (j: number) => ring[j % ring.length];
          const [a, b] = [at(i), at(to)];
          const { on } = step[i % ring.length];
          const [second, before] = [at(i + 1), at(to - 1)];
          const same = on < 0 ? [a, b].sort((x, y) => x - y).join() : `${[a, b].sort((x, y) => x - y).join()}~${[second, before].sort((x, y) => x - y).join()}`;
          let edge = edges.get(same);
          if (!edge) {
            if (on < 0) edge = { id: straight(points[a], points[b], corner(a), corner(b)), first: a, second };
            else {
              const { x, y, r, A, B, C } = barrels[on];
              const centre = plus(plus(scaled(A, x), scaled(B, y)), scaled(C, dot(points[a], C)));
              const turn = dot(cross(plus(points[a], scaled(centre, -1)), plus(points[second], scaled(centre, -1))), C);
              edge = { id: curve(centre, scaled(C, Math.sign(turn)), A, r, corner(a), corner(b)), first: a, second };
            }
            edges.set(same, edge);
          }
          walked.push(walk(edge.id, edge.first === a && (on < 0 || edge.second === second)));
          i = to;
        }
        return put(`${order ? 'FACE_BOUND' : 'FACE_OUTER_BOUND'}('',${loop(walked)},.T.)`);
      });
      if (k !== undefined) {
        const { x, y, r, A, B, C } = barrels[k];
        const centre = plus(scaled(A, x), scaled(B, y));
        const [a, b, c] = triangles[list[0]].map((i) => points[i]);
        const middle = scaled(plus(a, b, c), 1 / 3);
        const outward = dot(normalOf(list[0]), plus(middle, scaled(centre, -1), scaled(C, -dot(middle, C)))) > 0;
        out.push(put(`ADVANCED_FACE('',(${bounds.join(',')}),${barrel(centre, C, A, r)},${outward ? '.T.' : '.F.'})`));
      } else {
        const [{ ring, by }] = sorted;
        out.push(put(`ADVANCED_FACE('',(${bounds.join(',')}),${put(`PLANE('',${frame(points[ring[0]], by, plus(points[ring[1]], scaled(points[ring[0]], -1)))})`)},.T.)`));
      }
    }
    return [...lumps.values()].map((out) => put(`MANIFOLD_SOLID_BREP('${solid.label}',${put(`CLOSED_SHELL('',(${out.join(',')}))`)})`));
  };

  const app = put("APPLICATION_CONTEXT('automotive design')");
  put(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${app})`);
  const title = name.replace(/[^\x20-\x7e]|'/g, '');
  const product = put(`PRODUCT('${title}','${title}','',(${put(`PRODUCT_CONTEXT('',${app},'mechanical')`)}))`);
  const shape = put(`PRODUCT_DEFINITION_SHAPE('','',${put(`PRODUCT_DEFINITION('design','',${put(`PRODUCT_DEFINITION_FORMATION('','',${product})`)},${put(`PRODUCT_DEFINITION_CONTEXT('part definition',${app},'design')`)})`)})`);
  const mm = put('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))');
  const rad = put('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))');
  const sr = put('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
  const close = put(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-4),${mm},'distance_accuracy_value','')`);
  const context = put(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${close}))GLOBAL_UNIT_ASSIGNED_CONTEXT((${mm},${rad},${sr}))REPRESENTATION_CONTEXT('',''))`);
  const origin = frame([0, 0, 0], [0, 0, 1], [1, 0, 0]);
  const solids = drawing.solids.filter((solid) => solid.material !== 'panel').flatMap((solid) => { const mesh = solid.bites?.length ? carved(solid) : null; return mesh ? cutSolid(solid, mesh) : solidOf(solid); });
  put(`SHAPE_DEFINITION_REPRESENTATION(${shape},${put(`ADVANCED_BREP_SHAPE_REPRESENTATION('',(${[origin, ...solids].join(',')}),${context})`)})`);
  return ['ISO-10303-21;', 'HEADER;', "FILE_DESCRIPTION(('Qutlas drawing'),'2;1');", `FILE_NAME('${title}','${date.toISOString().slice(0, 19)}',(''),('Qutlas'),'','','');`, "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));", 'ENDSEC;', 'DATA;', ...rows, 'ENDSEC;', 'END-ISO-10303-21;', ''].join('\n');
}

// Bent parts are cut flat and folded, so their cutting file is the one to use.
export const hasStep = (drawing: Drawing) => !drawing.solids.some((solid) => solid.seam);
