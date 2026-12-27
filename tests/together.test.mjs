import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, diff, flatten, known, raise } from '../app/lib/draw/flat.ts';
import { fromQuery, sane, toQuery } from '../app/lib/draw/link.ts';
import { Together } from '../app/lib/draw/together.ts';

const start = () => fromQuery(new URLSearchParams('part=table&id=abcdef'));
const bar = (id, x) => ({ id, type: 'bar', view: 'front', x, y: 100, z: 20, length: 300, size: 40 });
const text = (flat) => JSON.stringify(Object.entries(flat).sort(([a], [b]) => (a < b ? -1 : 1)));

// The room, as the server keeps it: one change at a time, to everyone else in the same order.
function room(count) {
  let state = flatten(start());
  const people = Array.from({ length: count }, () => { const with_ = new Together(null); const one = { with_, spec: null, inbox: [], outbox: [], past: [] }; one.spec = with_.whole(state, 'change')(null); return one; });
  const send = (one) => { const patch = one.with_.next(one.spec, one.with_.turn); if (patch) one.outbox.push(JSON.parse(JSON.stringify(patch))); };
  const serve = (one) => { const patch = one.outbox.shift(); if (!patch) return; state = apply(state, patch); one.inbox.push('ok'); for (const other of people) if (other !== one) other.inbox.push(patch); };
  const read = (one) => { const said = one.inbox.shift(); if (!said) return; if (said === 'ok') one.with_.landed(); else one.spec = one.with_.others(said)(one.spec); };
  const settle = () => { for (let i = 0; i < 200; i += 1) for (const one of people) { while (one.inbox.length) read(one); send(one); serve(one); } };
  return { people, send, serve, read, settle, state: () => state };
}

test('a drawing comes back the same from its separate values', () => {
  const spec = sane({ ...start(), name: 'Desk', load: 90, notes: [{ id: 'aaaa', who: 'Ada', at: 1.7e9, text: 'hi', re: [{ who: 'Ben', at: 1.7e9 + 1, text: 'yes' }] }], locked: ['leg'], edits: { items: [bar('+1', 10)], gone: ['Leg'], moved: { Top: { w: 90 } }, made: { steel: 'stainless' } } });
  assert.equal(toQuery(sane(raise(JSON.parse(JSON.stringify(flatten(spec)))))), toQuery(spec));
  assert.ok(Object.keys(flatten(spec)).every(known));
  assert.deepEqual(diff(flatten(spec), flatten(sane(raise(flatten(spec))))), {});
});

test('two people changing different things both keep their work', () => {
  const { people: [a, b], settle } = room(2);
  a.spec = { ...a.spec, sizes: { ...a.spec.sizes, width: 700 } };
  b.spec = { ...b.spec, edits: { items: [bar('+9', 50)] } };
  settle();
  for (const one of [a, b]) { assert.equal(one.spec.sizes.width, 700); assert.equal(one.spec.edits.items[0].x, 50); }
});

test('two replies to one comment both stay', () => {
  const { people: [a, b], settle } = room(2);
  a.spec = { ...a.spec, notes: [{ id: 'aaaa', who: 'Ada', at: 1.7e9, text: 'hi' }] };
  settle();
  for (const [one, who] of [[a, 'Ada'], [b, 'Ben']]) one.spec = { ...one.spec, notes: [{ ...one.spec.notes[0], re: [{ who, at: 1.7e9 + 5, text: 'me' }] }] };
  settle();
  assert.equal(a.spec.notes[0].re.length, 2);
  assert.equal(b.spec.notes[0].re.length, 2);
});

test('a drag worked out from an older drawing does not undo what others did meanwhile', () => {
  const { people: [a, b], settle } = room(2);
  a.spec = { ...a.spec, edits: { items: [bar('+1', 10), bar('+2', 500)] } };
  settle();
  const held = a.spec; // the hand goes down on the first bar
  a.with_.touched();
  b.spec = { ...b.spec, edits: { items: [b.spec.edits.items[0], { ...b.spec.edits.items[1], x: 900 }] } };
  settle();
  a.spec = a.with_.put(a.spec, a.spec, { ...held, edits: { items: [{ ...held.edits.items[0], x: 77 }, held.edits.items[1]] } });
  settle();
  for (const one of [a, b]) assert.deepEqual(one.spec.edits.items.map((item) => item.x), [77, 900]);
});

test('undo takes back your own work and leaves everyone else\'s', () => {
  const { people: [a, b], settle } = room(2);
  const [old, mark] = [a.spec, a.with_.mark()];
  a.spec = { ...a.spec, sizes: { ...a.spec.sizes, width: 700 } };
  b.spec = { ...b.spec, units: 4 };
  settle();
  a.spec = a.with_.caughtUp(old, mark);
  settle();
  assert.equal(b.spec.units, 4);
  assert.equal(b.spec.sizes.width, old.sizes.width);
});

test('work done with no connection joins in on the way back', () => {
  const { people: [a, b], settle, state } = room(2);
  a.spec = { ...a.spec, name: 'Mine' };
  a.with_.next(a.spec, a.with_.turn);
  a.with_.dropped();
  b.spec = { ...b.spec, units: 3 };
  for (let i = 0; i < 4; i += 1) { const patch = b.with_.next(b.spec, b.with_.turn); if (patch) { b.outbox.push(patch); } }
  settle.call(null);
  a.spec = a.with_.whole(state(), 'change')(a.spec);
  settle();
  assert.equal(a.spec.units, 3);
  assert.equal(b.spec.name, 'Mine');
});

test('someone who may only comment sends nothing else', () => {
  const one = new Together(null);
  const spec = one.whole(flatten(start()), 'note')(null);
  assert.equal(one.next({ ...spec, units: 9 }, one.turn), null);
  assert.deepEqual(Object.keys(one.next({ ...spec, units: 9, notes: [{ id: 'aaaa', who: 'A', at: 1.7e9, text: 'x' }] }, one.turn)), ['note.aaaa']);
});

test('nonsense from someone else is dropped, not drawn', () => {
  const one = new Together(null);
  const spec = one.whole(flatten(start()), 'change')(null);
  const after = one.others({ 'item.+5': { id: '+5', type: 'bomb', x: 1e99 }, 'size.width': 'wide', model: 'nothing', 'moved.x': null, 'note.zz': 7 })(spec);
  assert.equal(after.model, 'table');
  assert.ok(!after.edits?.items?.length);
});

test('ten people making random changes in any order end with one drawing', () => {
  for (let seed = 1; seed <= 25; seed += 1) {
    let s = seed * 7919;
    const r = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n); };
    const { people, send, serve, read, settle, state } = room(10);
    for (let i = 0; i < 600; i += 1) {
      const one = people[r(10)];
      const what = r(9);
      const items = one.spec.edits?.items ?? [];
      const edit = (edits) => { one.spec = { ...one.spec, edits: { ...one.spec.edits, ...edits } }; };
      if (what === 0) one.spec = { ...one.spec, sizes: { ...one.spec.sizes, width: 500 + r(50) * 10 } };
      else if (what === 1) edit({ items: [...items, bar(`+${items.length * 10 + people.indexOf(one) + 1000 * i}`, r(900))] });
      else if (what === 2 && items.length) edit({ items: items.map((item, k) => (k === r(items.length) ? { ...item, x: r(900) } : item)) });
      else if (what === 3 && items.length) edit({ items: items.slice(1) });
      else if (what === 4) one.spec = { ...one.spec, units: 1 + r(9) };
      else if (what === 5) send(one);
      else if (what === 6) serve(one);
      else read(one);
    }
    settle();
    for (const one of people) { assert.equal(text(flatten(one.spec)), text(flatten(people[0].spec))); assert.equal(text(one.with_.base), text(state())); }
    assert.equal(toQuery(people[3].spec), toQuery(people[7].spec), 'pieces in the same order too');
  }
});
