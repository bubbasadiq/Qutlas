import assert from 'node:assert/strict';
import test from 'node:test';
import { draw, findModel } from '../app/lib/draw/models.ts';
import { stepsFor } from '../app/lib/draw/pack.ts';
import { plansOf } from '../app/lib/draw/parts.ts';
import { put } from '../app/lib/draw/more.ts';
import { fromQuery, toQuery } from '../app/lib/draw/link.ts';
import { fitFor, isTold, missed, reach, score, steels, treatment, usual } from '../app/lib/draw/program.ts';
import { readRequest } from '../app/lib/draw/read.ts';
import { gotIn, learnedFrom, outBy, planIn } from '../app/lib/record.ts';

const shown = (spec) => draw(findModel(spec.model), spec.sizes, 1, spec.holes, spec.edits);
const first = (text) => { const { spec } = readRequest(text); const drawing = shown(spec); return { spec, drawing, piece: drawing.pieces[0], id: drawing.parts[0].id }; };

test('the hardness we predict stays close to what was published, and the one it misses is still a miss', () => {
  const all = score();
  assert.equal(all.n, 58);
  assert.ok(all.off < 0.055 && all.worst < 0.22 && all.inside >= 56, JSON.stringify(all));
  assert.ok(score([missed]).off > 0.3);
  for (const steel of steels) for (const what of ['wear', 'strong']) { const one = usual(what, steel); assert.ok(isTold(one) && one.heat >= reach[what][0] && one.heat <= reach[what][1]); }
});
test('words can tell a part what to do, and it reaches the cut list, the workshop and the record', () => {
  const { spec, drawing, piece } = first('mill beater that resists wear');
  assert.equal(spec.name, 'Mill beater');
  const heat = treatment(piece.size);
  assert.equal(heat.steel.id, '1055');
  assert.deepEqual(stepsFor(piece).slice(1, 5), ['Harden in water from 829°C', 'Temper for an hour at 205°C', 'Measure how hard it is', 'Knock test one before the rest']);
  const plan = planIn(JSON.parse(JSON.stringify(plansOf(drawing)[0])));
  const check = plan.checks.find((one) => one.key === 'hard');
  assert.equal(check.of, '1055');
  assert.equal(outBy(check, { hard: heat.mid }), 0);
  assert.ok(outBy(check, { hard: 300 }) < 0);
  const got = gotIn({ width: 180, height: 50, hard: 540 }, plan.checks);
  const { hards, sizes } = learnedFrom([{ material: 'steel', t: 6, checks: plan.checks, set: null, got }]);
  assert.equal(hards['1055'].n, 1);
  assert.equal(sizes['steel|cut'].n, 2);
  assert.deepEqual(fromQuery(new URLSearchParams(toQuery(spec))).edits.more.told, spec.edits.more.told);
  const next = readRequest('make it high strength', spec);
  assert.equal(Object.values(next.spec.edits.more.told)[0].does, 'strong');
});
test('it says no where the sum does not hold, and hands what could hurt someone to our team', () => {
  const { spec, drawing, id } = first('wear plate 400x200 10mm');
  assert.ok(fitFor(drawing, id, 'wear').steels.length);
  assert.equal(fitFor(drawing, id, 'shock').why, 'team');
  assert.equal(fitFor(drawing, id, 'wear', undefined, 'Lifting hook').why, 'team');
  assert.match(fitFor(drawing, id, 'wear', put(spec.edits, 'looks', 'all', { f: 'galvanised' }).more).why, /Galvanising/);
  assert.equal(fitFor(drawing, id, 'strong').steels.length, 0); // too thick to harden right through
  const brake = first('brake disc that resists wear');
  assert.match(brake.piece.size, /our team to say how/);
  assert.equal(treatment(brake.piece.size), null);
  assert.equal(readRequest('something that resists wear').kind, readRequest('something').kind);
  assert.equal(isTold({ does: 'wear', steel: '1055', heat: 600 }), false);
  assert.equal(isTold({ does: 'shock', steel: '1055', heat: 205 }), false);
});
