import assert from 'node:assert/strict';
import test from 'node:test';
import { coreFor, fullness, softened } from '../app/lib/draw/core.ts';
import { flipOver } from '../app/lib/draw/arrange.ts';
import { newForm, newFree } from '../app/lib/draw/craft.ts';
import { putDown } from '../app/lib/draw/edit.ts';
import { cuttingFile } from '../app/lib/draw/files.ts';
import { cutsFor, flexed, flexible, flexing, layoutOf, mostCuts, reachable, sheetsFor } from '../app/lib/draw/flex.ts';
import { aboutOf, carved, joined, loadKernel, openedUp } from '../app/lib/draw/kernel.ts';
import { fromQuery, toQuery } from '../app/lib/draw/link.ts';
import { loadOf } from '../app/lib/draw/load.ts';
import { lumpOf } from '../app/lib/draw/lump.ts';
import { snagsOf } from '../app/lib/draw/making.ts';
import { draw, findModel, startSizes } from '../app/lib/draw/models.ts';
import { jobRows } from '../app/lib/draw/pack.ts';
import { plansOf } from '../app/lib/draw/parts.ts';
import { readRequest } from '../app/lib/draw/read.ts';
import { learnedFrom, outBy, planIn } from '../app/lib/record.ts';

const own = findModel('own');
const put = (item) => putDown({}, [item]).edits;
const drawn = (edits) => draw(own, startSizes(own), 1, undefined, edits);
const loose = ({ faces }) => { const edges = new Map(); for (const face of faces) face.forEach((a, i) => { const key = `${a},${face[(i + 1) % 3]}`; edges.set(key, (edges.get(key) ?? 0) + 1); }); return [...edges].filter(([key, n]) => { const [a, b] = key.split(','); return n !== 1 || edges.get(`${b},${a}`) !== 1; }).length; };
const board = (p, m = 'plywood') => newForm('flex', 'front', 0, 0, 0, { p: { d: 200, deg: 90, long: 300, a: 100, b: 100, t: 6, ...p }, m });

test('cuts are found for a curve, and really let it go that far', () => {
  for (const m of flexible) for (const t of sheetsFor(m)) for (const d of [t * 15, t * 60]) for (const deg of [45, 180]) {
    const p = { d, deg, long: 300, a: 50, b: 50, t };
    const cuts = cutsFor(p, m);
    if (!cuts) { const next = reachable(p, m); assert.ok(next === null || (next > d && cutsFor({ ...p, d: next }, m)), `${m} ${t} ${d}`); continue; }
    const full = { ...p, ...cuts };
    assert.ok(flexing(full, m).ok && flexing(full, m).r * 2 <= d, `${m} ${t} ${d}`);
    assert.ok(layoutOf(full).count <= mostCuts);
    const { made, width } = flexed(full);
    assert.equal(loose(made), 0, `${m} ${t} ${d} ${deg} is closed`);
    assert.ok(Math.abs(width - 100 - ((d + t) * deg * Math.PI) / 360) < 0.01, 'as long flat as it is curved');
  }
});
test('longer cuts and thinner strips bend further, and a thicker board less', () => {
  const p = { d: 200, deg: 90, long: 400, a: 0, b: 0, t: 6, web: 4, slit: 40, gap: 6, cut: 0.4 };
  const r = (more, m = 'plywood') => flexing({ ...p, ...more }, m).r;
  assert.ok(r({ slit: 80 }) < r({}) && r({ web: 6 }) > r({}) && r({ t: 12 }) > r({}));
});
test('a board too thick for its curve says so, and the fix works', () => {
  for (const p of [{ t: 18 }, { t: 18, d: 60 }, { d: 20, t: 25 }, { deg: 300, a: 300, b: 300 }, { t: 7 }]) {
    let edits = put(board(p));
    const first = snagsOf(drawn(edits), edits).filter((one) => /curve|run into|sold/.test(one.words));
    assert.ok(first.length, JSON.stringify(p));
    for (let go = 0; go < 4; go += 1) { const [snag] = snagsOf(drawn(edits), edits).filter((one) => one.fix); if (!snag) break; edits = snag.fix.go(edits); }
    assert.deepEqual(snagsOf(drawn(edits), edits), [], JSON.stringify(p));
  }
});
test('a curved board is cut flat, with every cut in the file, and holes only in its flat ends', () => {
  const edits = put(board({}));
  const [piece] = drawn(edits).pieces;
  assert.ok(piece.flat.slits.length > 20 && !piece.line);
  assert.equal((cuttingFile([piece]).match(/\r\nLINE\r\n8\r\nCUT/g) ?? []).length, piece.flat.slits.length);
  for (const [x1, y1, x2, y2] of piece.flat.slits) assert.ok(x1 === x2 && x1 >= 99.9 && x1 <= piece.flat.width - 99.9 && y1 >= 0 && y2 <= 300.01);
  const hole = (x) => drawn(putDown(edits, [{ type: 'shape', shape: 'circle', view: 'top', cut: true, x, y: 0, z: -100, w: 10, h: 10, t: 20 }]).edits);
  assert.equal(hole(-60).pieces[0].flat.holes.length, 1);
  assert.match(hole(30).checks.join(), /flat ends/);
  assert.match(loadOf(drawn(edits), { kg: 10, ids: [], way: 'down', held: 'floor' }).why, /cannot carry/);
  assert.match(jobRows(drawn(edits))[0].steps.join(), /Laser cut,Bend round a 200mm former,Fix both ends/);
});
test('turned over in a mirror, it lands where its reflection is', () => {
  const edits = put({ ...board({ deg: 120, a: 60, b: 160 }), turn: 20 });
  const spots = (one) => { const { points } = drawn(one).solids[0].made; return Array.from({ length: points.length / 3 }, (_, i) => [points[i * 3], points[i * 3 + 1]]); };
  const from = spots(edits);
  const mid = [0, 1].map((k) => { const all = from.map((p) => p[k]); return (Math.min(...all) + Math.max(...all)) / 2; });
  for (const [way, k] of [['across', 0], ['up', 1]]) {
    const to = spots(flipOver(edits, drawn(edits), ['+1'], 'front', way).edits);
    for (let i = 0; i < from.length; i += 211) { const p = [...from[i]]; p[k] = 2 * mid[k] - p[k]; assert.ok(Math.min(...to.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]))) < 0.5, way); }
  }
});
test('what a board reached is measured, and teaches the next one', () => {
  const [plan] = plansOf(drawn(put(board({}))));
  const check = plan.checks.find((one) => one.key === 'curve');
  assert.ok(check.want === 200 && check.say < 200);
  assert.deepEqual(planIn(plan).checks, plan.checks);
  assert.equal(outBy(check, { curve: 160 }), 0);
  assert.equal(outBy(check, { curve: 230 }), 30);
  assert.ok(Math.abs(learnedFrom([{ ...plan, set: null, got: { width: 300, height: 300, curve: check.say * 1.1 } }]).curves['plywood|6'].sum - 1.1) < 1e-9);
});
test('curved boards and lattices are drawn from words, and survive a link', () => {
  const said = (words) => { const { spec } = readRequest(words); return { spec, item: spec.edits.items[0] }; };
  const { item } = said('flexible 6mm mdf 600x300 bends around 150mm');
  assert.ok(item.form === 'flex' && item.m === 'mdf' && item.p.d === 150 && item.p.t === 6 && item.p.long === 300);
  assert.equal(said('living hinge in 3mm ply 400mm long').item.p.t, 3);
  assert.equal(said('100 x 60 x 40 block with a lattice inside').item.core.kind, 'gyroid');
  assert.equal(said('block 100x60x40 with struts inside').item.core.kind, 'struts');
  assert.equal(said('3d printed knob 50mm across').item.m, 'printed');
  assert.equal(readRequest('steel gate 3m with lattice').spec.model, 'gate');
  for (const words of ['flexible 6mm mdf 600x300 bends around 150mm', '50mm cube with gyroid infill']) { const { spec, item: one } = said(words); assert.deepEqual(fromQuery(new URLSearchParams(toQuery(spec))).edits.items[0], one); }
  const bad = said('50mm cube with gyroid infill').spec;
  for (const core of [{ kind: 'x', wall: 1, cell: 10, web: 1, drain: 0 }, { kind: 'gyroid', wall: 1, cell: 0, web: 1, drain: 0 }, 7]) assert.ok(!fromQuery(new URLSearchParams(toQuery({ ...bad, edits: { items: [{ ...bad.edits.items[0], core }] } })))?.edits?.items?.length);
});

const shells = ({ points: P, triangles: T }) => {
  const lead = Int32Array.from({ length: P.length / 3 }, (_, i) => i);
  const of = (i) => { while (lead[i] !== i) i = lead[i]; return i; };
  for (let i = 0; i < T.length; i += 3) { lead[of(T[i])] = of(T[i + 1]); lead[of(T[i + 1])] = of(T[i + 2]); }
  return new Set(Array.from(T, of)).size;
};
const block = (p, m = 'printed') => newForm('block', 'front', 0, 0, 0, { p: { w: 100, h: 40, deep: 60, r: 0, round: 0, ...p }, m });
test('a lattice is one closed piece, open underneath, and weighs what the list says', async () => {
  assert.ok(await loadKernel());
  for (const item of [block({}), block({ w: 60, h: 60, r: 4 }), block({ w: 50, h: 120, deep: 50, round: 1 }, 'aluminium'), newFree('knob', 0, 0, undefined, 'printed'), newFree('plain', 0, 0, undefined, 'printed')]) for (const kind of ['gyroid', 'struts']) {
    const edits = put({ ...item, core: coreFor([item.w, item.h, item.t], item.m, kind) });
    const drawing = drawn(edits);
    assert.deepEqual(snagsOf(drawing, edits), []);
    const [solid] = drawing.solids;
    const mesh = carved(solid, true);
    assert.equal(shells(mesh), 1, 'nothing loose in it, and nothing shut in');
    assert.ok(mesh.triangles.length / 3 < 700000);
    const real = (aboutOf({ drawing, ids: [] }).cm3 * (item.m === 'printed' ? 1270 : 2700)) / 1e6;
    assert.ok(Math.abs(drawing.pieces[0].kg / real - 1) < 0.1, `${kind} said ${drawing.pieces[0].kg}, is ${real}`);
    assert.ok(carved(solid).triangles.length < mesh.triangles.length / 4, 'the plain shape is still what is drawn');
    assert.ok(joined(drawing, true).triangles.length > joined(drawing).triangles.length * 4);
    assert.ok(openedUp(drawing).solids[0].fine);
  }
});
test('shut in, a lattice keeps its gaps', async () => {
  await loadKernel();
  const item = block({});
  assert.equal(shells(carved(drawn(put({ ...item, core: { ...coreFor([100, 40, 60], 'printed'), drain: 0 } })).solids[0], true)), 3); // the outside, and the two sets of gaps in a gyroid
});
test('a lattice that cannot be printed says so, and the fix works', () => {
  const base = coreFor([100, 40, 60], 'printed');
  for (const [item, core] of [[block({}, 'oak'), base], [block({}), { ...base, web: 0.3 }], [block({ h: 6 }), base], [block({ h: 3 }), base], [block({}), { ...base, cell: 6 }], [block({}), { ...base, web: 14 }]]) {
    let edits = put({ ...item, core });
    assert.ok(snagsOf(drawn(edits), edits).some((one) => one.key.startsWith('core:')));
    for (let go = 0; go < 4; go += 1) { const [snag] = snagsOf(drawn(edits), edits); if (!snag) break; edits = snag.fix.go(edits); }
    assert.deepEqual(snagsOf(drawn(edits), edits), []);
  }
});
test('a lattice bends more than solid and less than the skin alone would', async () => {
  await loadKernel();
  const [w, h, b] = [300, 50, 50];
  const load = { kg: 10, ids: [], way: 'down', held: 'left', on: 'edge' };
  const sag = (core) => lumpOf({ drawing: drawn(put({ ...block({ w, h, deep: b }), ...(core ? { core } : {}) })), load }).sag;
  const core = { kind: 'gyroid', wall: 3, cell: 18, web: 1.6, drain: 4 };
  const by = (inner) => (98.1 * 285 ** 3) / 3 / (1800 * ((b * h ** 3) / 12 - ((b - 6) * (h - 6) ** 3 * (1 - inner)) / 12));
  const got = sag(core);
  assert.ok(got > sag() * 1.5 && got > by(softened(core).E) && got < by(softened(core).E) * 1.5, `${got}`);
  assert.ok(fullness({ ...core, web: 3 }) > fullness(core) && softened({ ...core, web: 3 }).E > softened(core).E);
});
test('a block with rounded edges is a real solid', async () => {
  await loadKernel();
  for (const w of [30, 100]) for (const r of [1, 4, 8]) for (const round of [0, 1]) assert.ok(carved(drawn(put(block({ w, h: 60, deep: round ? w : 60, r, round }, 'steel'))).solids[0]), `${w} ${r} ${round}`);
});
