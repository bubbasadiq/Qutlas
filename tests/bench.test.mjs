import assert from 'node:assert/strict';
import test from 'node:test';
import { readRequest } from '../app/lib/draw/read.ts';
import { draw, findModel } from '../app/lib/draw/models.ts';
import { fitOf, loadKernel } from '../app/lib/draw/kernel.ts';
import { loadOf } from '../app/lib/draw/load.ts';
import { stiffen } from '../app/lib/draw/stiffen.ts';

await loadKernel();
const own = findModel('own');
const load = { kg: 1500, ids: [], way: 'down', held: 'floor' };
const made = (words) => { const asked = readRequest(words); return asked.spec ?? asked; };

test('a shelf made thicker still sits on its rails', () => {
  const { sizes, edits } = made('workbench 1600 x 700 with wheels, drawers, vice and lower shelf');
  const strong = stiffen(own, sizes, edits, load);
  assert.ok(strong.done);
  assert.ok(strong.changed.includes('Shelf'));
  assert.deepEqual(fitOf(draw(own, strong.sizes, 1, undefined, strong.edits)).clashes, []);
});
test('a bench with a tool board can be loaded', () => {
  const { sizes, edits } = made('workbench 1600 x 700 with tool board');
  assert.equal(loadOf(draw(own, sizes, 1, undefined, edits), load).why, undefined);
});
