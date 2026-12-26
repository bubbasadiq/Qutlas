// A 3D file engineers can open in any CAD program (STEP, ISO 10303-21). Each part is its own solid, full size in millimetres.
import { carved, type Mesh } from './kernel.ts';
import type { Drawing, Solid, Vec } from './models.ts';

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
    const wind = (list: [number, number][]) => (up ? list : [...list].reverse());
    const W = scaled(w, 1 / size(w));
    const faces: string[] = [];
    const lows: string[] = [];
    const tops: string[] = [];
    // The walls of one outline. `inside` turns them to face into an opening.
    const walls = (outline: [number, number][], inside: boolean) => {
      const list = inside ? [...wind(outline)].reverse() : wind(outline);
      const low = list.map(([x, y]) => place(x, y, false));
      const top = list.map(([x, y]) => place(x, y, true));
      const vl = low.map(vertex);
      const vt = top.map(vertex);
      const next = (i: number) => (i + 1) % list.length;
      const el = low.map((p, i) => straight(p, low[next(i)], vl[i], vl[next(i)]));
      const et = top.map((p, i) => straight(p, top[next(i)], vt[i], vt[next(i)]));
      const es = low.map((p, i) => straight(p, top[i], vl[i], vt[i]));
      list.forEach((_, i) => {
        const run = plus(low[next(i)], scaled(low[i], -1));
        const bound = put(`FACE_OUTER_BOUND('',${loop([walk(el[i], true), walk(es[next(i)], true), walk(et[i], false), walk(es[i], false)])},.T.)`);
        faces.push(put(`ADVANCED_FACE('',(${bound}),${put(`PLANE('',${frame(low[i], cross(run, W), run)})`)},.T.)`));
      });
      lows.push(loop([...el].reverse().map((edge) => walk(edge, false))));
      tops.push(loop(et.map((edge) => walk(edge, true))));
    };
    walls(solid.face ?? [[0, 0], [a, 0], [a, b], [0, b]], false);
    const t = solid.hollow;
    if (t) walls([[t, t], [a - t, t], [a - t, b - t], [t, b - t]], true);
    for (const loop of solid.inner ?? []) walls([...loop].reverse(), true); // openings run the other way round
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

  // A piece with shapes cut through it, from the kernel. Triangles in one plane become one face, with its openings.
  const cutSolid = (label: string, { points, triangles, faces }: Mesh) => {
    const corners = new Map<number, string>();
    const corner = (i: number) => corners.get(i) ?? corners.set(i, vertex(points[i])).get(i)!;
    const edges = new Map<string, string>();
    const edge = (a: number, b: number) => { const key = a < b ? `${a},${b}` : `${b},${a}`; if (!edges.has(key)) { const [p, q] = a < b ? [a, b] : [b, a]; edges.set(key, straight(points[p], points[q], corner(p), corner(q))); } return walk(edges.get(key)!, a < b); };
    const groups = new Map<number, [number, number, number][]>();
    triangles.forEach((triangle, i) => { const found = groups.get(faces[i]); if (found) found.push(triangle); else groups.set(faces[i], [triangle]); });
    const out: string[] = [];
    for (const group of groups.values()) {
      const next = new Map<number, number[]>();
      const own = new Set(group.flatMap(([a, b, c]) => [`${a},${b}`, `${b},${c}`, `${c},${a}`]));
      for (const key of own) { const [a, b] = key.split(',').map(Number); if (!own.has(`${b},${a}`)) next.set(a, [...(next.get(a) ?? []), b]); }
      const loops: number[][] = [];
      while (next.size) {
        const start = next.keys().next().value!;
        const ring: number[] = [];
        let at = start;
        do { ring.push(at); const ways = next.get(at); if (!ways) break; const to = ways.pop()!; if (!ways.length) next.delete(at); at = to; } while (at !== start);
        if (ring.length > 2) loops.push(ring);
      }
      if (!loops.length) continue;
      const area = (ring: number[]) => ring.reduce<Vec>((sum, i, k) => plus(sum, cross(points[i], points[ring[(k + 1) % ring.length]])), [0, 0, 0]);
      const sorted = loops.map((ring) => ({ ring, by: area(ring) })).sort((p, q) => size(q.by) - size(p.by));
      const [{ ring: outer, by }] = sorted;
      const run = plus(points[outer[1]], scaled(points[outer[0]], -1));
      out.push(put(`ADVANCED_FACE('',(${sorted.map(({ ring }, i) => put(`${i ? 'FACE_BOUND' : 'FACE_OUTER_BOUND'}('',${loop(ring.map((a, k) => edge(a, ring[(k + 1) % ring.length])))},.T.)`)).join(',')}),${put(`PLANE('',${frame(points[outer[0]], by, run)})`)},.T.)`));
    }
    return put(`MANIFOLD_SOLID_BREP('${label}',${put(`CLOSED_SHELL('',(${out.join(',')}))`)})`);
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
  const solids = drawing.solids.filter((solid) => solid.material !== 'panel').map((solid) => { const mesh = solid.bites?.length ? carved(solid) : null; return mesh ? cutSolid(solid.label, mesh) : solidOf(solid); });
  put(`SHAPE_DEFINITION_REPRESENTATION(${shape},${put(`ADVANCED_BREP_SHAPE_REPRESENTATION('',(${[origin, ...solids].join(',')}),${context})`)})`);
  return ['ISO-10303-21;', 'HEADER;', "FILE_DESCRIPTION(('Qutlas drawing'),'2;1');", `FILE_NAME('${title}','${date.toISOString().slice(0, 19)}',(''),('Qutlas'),'','','');`, "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));", 'ENDSEC;', 'DATA;', ...rows, 'ENDSEC;', 'END-ISO-10303-21;', ''].join('\n');
}

// Bent parts are cut flat and folded, so their cutting file is the one to use.
export const hasStep = (drawing: Drawing) => !drawing.solids.some((solid) => solid.seam);
