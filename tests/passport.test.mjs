import assert from 'node:assert/strict';
import test from 'node:test';
import { figuresOf, passportIds, passportOf, shapingOf } from '../app/lib/draw/passport.ts';
import { rulesOf } from '../app/lib/draw/shop.ts';
import { stuff } from '../app/lib/draw/stuff.ts';

test('what we design to stays on the careful side of what is published', () => {
  for (const id of passportIds) {
    const { weight, stiff, strong } = passportOf(id);
    const { E, allow } = rulesOf(id);
    if (weight) assert.ok(stuff[id].kgPerM3 >= weight.low * 0.95 && stuff[id].kgPerM3 <= weight.high * 1.15, `${id} weight`);
    if (stiff) assert.ok(E <= stiff.low * 1.001, `${id} stiffness`);
    if (strong) assert.ok(allow <= strong.low * 0.7, `${id} strength`);
  }
});
test('every published figure names its source, and every material has a page of rules', () => {
  for (const id of passportIds) {
    for (const said of Object.values(passportOf(id))) assert.match(said.from.href, /^https:\/\//, id);
    assert.equal(figuresOf(id).length, 3);
    for (const t of stuff[id].sheet) assert.ok(shapingOf(id, t).every(([, say]) => !/NaN|undefined/.test(say)), id);
  }
});
