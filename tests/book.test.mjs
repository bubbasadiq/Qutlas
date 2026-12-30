import assert from 'node:assert/strict';
import test from 'node:test';
import { readRequest } from '../app/lib/draw/read.ts';
import { book, findRecipe, groups } from '../app/lib/draw/book/index.ts';
import { leadIds, leadsFor } from '../app/lib/draw/book/leads.ts';
import { names } from '../app/lib/draw/book/names.ts';
import { design, extrasIn, remade } from '../app/lib/draw/book/make.ts';
import { draw, findModel, startSizes } from '../app/lib/draw/models.ts';
import { fitOf, loadKernel } from '../app/lib/draw/kernel.ts';
import { snagsOf } from '../app/lib/draw/making.ts';
import { fromQuery, toQuery } from '../app/lib/draw/link.ts';
import { put } from '../app/lib/draw/more.ts';

await loadKernel();
const own = findModel('own');
const shown = (edits) => draw(own, startSizes(own), 1, undefined, edits);
const wrong = (edits) => { const drawing = shown(edits); const { clashes, apart, gone } = fitOf(drawing); return [...snagsOf(drawing, edits).map((one) => one.words), ...clashes.map((one) => `${one.labels.join(' in ')}`), ...[...apart, ...gone].map((one) => one.label)]; };

test('everything in the book can be made as it comes', () => {
  assert.ok(book.length >= 540);
  assert.equal(new Set(book.map((one) => one.id)).size, book.length);
  for (const one of book) { assert.ok(groups.includes(one.group), one.group); const { edits } = design(one); assert.ok(edits.items.length <= 400, one.id); assert.equal(new Set(edits.items.map((item) => item.id)).size, edits.items.length, one.id); assert.deepEqual(wrong(edits), [], one.id); }
});
test('and still can when it is made smaller or bigger', () => {
  const bad = [];
  for (const one of book) for (const k of [0.7, 1.4]) {
    const said = Object.fromEntries(Object.entries(one.sizes).map(([key, size]) => [key, size.start * k]));
    const { edits } = design(one, said);
    if (edits.items.length > 400) bad.push(`${one.id} ${edits.items.length} pieces`);
    const words = wrong(edits); if (words.length) bad.push(`${one.id} x${k}: ${words[0]}`);
  }
  assert.ok(bad.length <= 6, bad.join('\n')); // the few left are said to the designer, with the way to put them right
});
test('nothing breaks at the ends of any size', () => {
  for (const one of book) for (const end of ['min', 'max']) for (const key of [...Object.keys(one.sizes), 'all']) {
    const { edits } = design(one, Object.fromEntries(Object.entries(one.sizes).filter(([each]) => key === 'all' || each === key).map(([each, size]) => [each, size[end]])));
    const lost = edits.items.filter((item) => ['x', 'y', 'z', 'w', 'h', 't', 'length', 'size'].some((field) => field in item && !Number.isFinite(item[field])) || (item.type === 'shape' && !(item.w > 0 && item.h > 0 && item.t > 0)) || (item.type === 'bar' && !(item.length > 0)));
    assert.deepEqual(lost, [], `${one.id} ${key} ${end}`);
  }
});
test('each name opens what it is a name for, and no name is used twice', () => {
  const seen = new Map();
  for (const line of names.trim().split('\n')) {
    const [id, list] = line.split(' | ');
    assert.ok(book.some((one) => one.id === id), id);
    for (const each of list.split(', ')) {
      const [name, sizes = ''] = each.split(':');
      assert.ok(!seen.has(name) || seen.get(name) === id, `${name}: ${id} and ${seen.get(name)}`); seen.set(name, id);
      assert.equal(findRecipe(name)?.recipe.id, id, name);
      for (const pair of sizes.split(' ').filter(Boolean)) assert.ok(pair.split('=')[0] in book.find((one) => one.id === id).sizes, `${name} ${pair}`);
    }
  }
  assert.ok(seen.size > 6000);
});
test('a design from the book survives being shared', () => {
  for (const one of book) {
    const { edits, sizes } = design(one);
    const spec = { model: 'own', sizes, units: 1, name: one.name, edits };
    const back = fromQuery(new URLSearchParams(toQuery(spec)));
    assert.equal(back?.edits.items.length, edits.items.length, one.id);
    assert.deepEqual(back.edits.more.from, edits.more.from, one.id);
    assert.deepEqual(back.edits.more.vars, edits.more.vars, one.id);
    assert.equal(remade(back.edits, put(back.edits, 'names', 'x', 'y')).items.length, edits.items.length);
  }
});
test('a size is changed, and what was done by hand stays', () => {
  const one = book.find((each) => each.id === 'bookcase');
  const { edits } = design(one);
  const id = (label, n = 0) => edits.items.filter((item) => edits.more.names[item.id] === label)[n].id;
  const [side, shelf, back] = [id('Side'), id('Shelf', 1), id('Back')];
  const mine = { ...edits, items: [...edits.items.filter((item) => item.id !== back).map((item) => (item.id === shelf ? { ...item, corner: 12 } : item)), { ...edits.items[0], id: '+3', x: 5000 }] };
  const now = remade(mine, put(put(mine, 'vars', 'height', '2200'), 'vars', 'shelves', '6'));
  const at = (which) => now.items.find((item) => item.id === which);
  assert.equal(at(side).h, 2200);
  assert.equal(at(shelf).corner, 12);
  assert.equal(at(back), undefined);
  assert.equal(at('+3').x, 5000);
  assert.equal(now.items.filter((item) => now.more.names[item.id] === 'Shelf').length, 6);
  const less = remade(now, put(now, 'vars', 'shelves', '2'));
  assert.equal(less.items.filter((item) => less.more.names[item.id] === 'Shelf').length, 2);
  // Out of reach comes back to what can be made.
  assert.equal(remade(now, put(now, 'vars', 'height', '90000')).more.vars.height, String(one.sizes.height.max));
});
test('sizes, counts and extras are read from plain words', () => {
  const vars = (words) => { const got = readRequest(words); assert.equal(got.kind, 'drawn', words); return { ...Object.fromEntries(Object.entries(got.spec.edits.more.vars).map(([key, n]) => [key, Number(n)])), units: got.spec.units, with: extrasIn(got.spec.edits).join(), id: got.spec.edits.more.from.recipe, made: got.spec.edits.made?.steel }; };
  const has = (words, want) => { const got = vars(words); for (const [key, value] of Object.entries(want)) assert.equal(got[key], value, `${words}: ${key}`); };
  has('gear with 40 teeth 200mm across', { id: 'gear', teeth: 40, across: 200 });
  has('40 tooth gear', { teeth: 40, across: 252 });
  has('two gears with 20 and 60 teeth', { id: 'gears', first_teeth: 20, second_teeth: 60, units: 1 });
  has('gears 3 to 1', { first_teeth: 18, second_teeth: 54 });
  has('shaft with two gears and a pulley', { id: 'drive', gears: 2, pulleys: 1, sprockets: 0 });
  has('axle with 4 wheels', { id: 'axle', wheels: 4, units: 1 });
  has('wind turbine with 5 blades 4m across', { blades: 5, across: 4000 });
  has('workbench 1.8m wide with drawers and wheels', { width: 1800, with: 'wheels,drawers' });
  has('bookcase on wheels', { with: 'wheels' });
  has('bookcase 2m high with 6 shelves', { height: 2000, shelves: 6 });
  has('3 step ladder', { id: 'stepladder', steps: 3, units: 1 });
  has('6 bar stools', { id: 'stool', height: 750, units: 6 });
  has('wine rack for 24 bottles', { across: 6, up: 4 });
  has('reducer 200 to 100', { across: 200, small_end: 100 });
  has('500 litre drum', { id: 'drum2', units: 1 });
  has('aluminium flywheel 300mm across', { made: 'aluminium', across: 300 });
  has('chiken cage', { id: 'batterycage' });
  has('a cage for my dog', { id: 'cage' });
  has('something to hang my clothes', { id: 'clothesrail' });
  has('window 4 by 4', { id: 'windowframe', width: 1219.2 });
});
test('and changed with them', () => {
  const say = (words, now) => { const got = readRequest(words, now); assert.equal(got.kind, 'drawn', words); return got.spec; };
  let spec = say('bookcase');
  spec = say('6 shelves', spec); assert.equal(spec.edits.more.vars.shelves, '6');
  spec = say('add 1 shelf', spec); assert.equal(spec.edits.more.vars.shelves, '7');
  spec = say('200mm taller', spec); assert.equal(spec.edits.more.vars.height, '2000');
  spec = say('add wheels', spec); assert.deepEqual(extrasIn(spec.edits), ['wheels']);
  assert.equal(spec.edits.items.filter((item) => item.form === 'castor').length, 4);
  spec = say('remove the wheels', spec); assert.deepEqual(extrasIn(spec.edits), []);
  spec = say('make it oak', spec); assert.ok(spec.edits.items.some((item) => item.m === 'oak'));
  assert.equal(readRequest('nice', spec).kind, 'unclear');
  const gear = say('gear'); assert.equal(say('32 teeth', gear).edits.more.vars.teeth, '32');
});
test('wheels go under anything that stands on the floor', () => {
  const bad = [];
  for (const one of book) { const { edits, without } = design(one, {}, ['wheels']); if (without.length || one.can?.includes('wheels')) continue; const words = wrong(edits); if (words.length) bad.push(`${one.id}: ${words[0]}`); }
  assert.deepEqual(bad, []);
});

test('standard parts are read by the sizes they are sold in, and are bought as one line each', () => {
  for (const [text, id, want] of [['M12 x 50 bolt', 'hexbolt', { thread: '12', length: '50' }], ['6205 bearing', 'ballbearing', { bore: '25', across: '52', width: '15' }], ['2 inch elbow', 'elbow', { pipe: '60.3' }], ['m8 nut', 'hexnut', { thread: '8' }], ['plywood 600x400 18mm', 'boardstock', { length: '600', width: '400', thickness: '18' }]]) {
    const { more } = readRequest(text).spec.edits;
    assert.equal(more.from.recipe, id, text);
    for (const [key, value] of Object.entries(want)) assert.equal(more.vars[key], value, `${text} ${key}`);
  }
  assert.equal(readRequest('angle iron 50x50 3m').spec.name, 'Angle');
  for (const one of book.filter((each) => each.series)) for (const row of one.series.rows) { const { edits } = design(one, Object.fromEntries(one.series.keys.map((key, i) => [key, row[i + 1]]))); assert.deepEqual(wrong(edits), [], `${one.id} ${row[0]}`); }
});
test('a thing we do not draw whole still leads somewhere, and a holder for anything is a holder', () => {
  for (const id of leadIds()) assert.ok(book.some((one) => one.id === id), id);
  for (const text of ['car', 'phone', 'a motorcycle', 'fridge', 'generator', 'telescope', 'helicopter']) { assert.equal(readRequest(text).kind, 'unknown', text); assert.ok(leadsFor(text).length >= 5, text); }
  assert.deepEqual(leadsFor('hello'), []);
  assert.equal(readRequest('holder for my drill').spec.name, 'Drill holder');
  assert.equal(readRequest('wooden bracket').kind, 'unknown');
});
