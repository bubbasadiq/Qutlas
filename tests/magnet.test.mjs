import assert from 'node:assert/strict';
import test from 'node:test';
import { along, caught, clear, gridStep, spots, stepFor } from '../app/lib/draw/magnet.ts';

test('a piece follows the hand along the way it is dragged', () => {
  assert.deepEqual(along([[0.5, 0]], [100, 40], 0.1), [200]);
  const [x, y] = along([[0.5, 0], [0.3, -0.4]], [80, -40], 0.1);
  assert.ok(Math.abs(0.5 * x + 0.3 * y - 80) < 1e-9 && Math.abs(-0.4 * y + 40) < 1e-9);
});
test('a direction that points at your eye never throws the piece away', () => {
  for (let n = 0; n <= 40; n += 1) { const s = n / 400; const [far] = along([[s, 0]], [300, 0], 0.1); assert.ok(far <= 300 / 0.1 + 1e-6 && far >= 0, `${s} ${far}`); }
  assert.equal(along([[0, 0]], [300, 0], 0.1)[0], 0);
  const [a, b] = along([[0.5, 0], [0.49, 0.01]], [200, 200], 0.17);
  assert.ok(Math.hypot(a, b) < 300 / 0.17, `${a} ${b}`);
  assert.equal(clear([[0.5, 0], [0.49, 0.01]], 0.17), false);
  assert.equal(clear([[0.5, 0], [0, 0.5]], 0.17), true);
});
test('it catches on the edge and the middle of its neighbours, and otherwise lands on round steps', () => {
  const box = { lo: [0, 0, 0], hi: [40, 40, 40] };
  const other = { lo: [203, 0, 0], hi: [300, 60, 40] };
  assert.equal(caught(box, 0, 160, [other], 8, 5).by, 163); // side by side, touching
  assert.equal(caught(box, 1, 12, [other], 4, 5).by, 10); // middles in line
  assert.equal(caught(box, 0, 88, [other], 8, 5).by, 90);
  assert.equal(caught(box, 0, 160, [other], 8, 5).on, other);
});
test('steps and grid lines are round numbers', () => {
  assert.deepEqual([3, 1, 0.3, 0.1, 0.01].map(stepFor), [1, 5, 10, 25, 100]);
  assert.deepEqual([0.5, 7, 15, 60, 150, 900].map(gridStep), [1, 10, 20, 100, 200, 1000]);
});

test('a copied wall is shown to the other end of what it sits against, and never to a place already taken', () => {
  const wall = { lo: [0, 0, 0], hi: [18, 100, 400] };
  const bottom = { lo: [18, 0, 0], hi: [482, 12, 400] };
  const copy = { lo: [40, 0, 0], hi: [58, 100, 400] };
  const places = spots(copy, [wall, bottom]);
  assert.ok(places.some((one) => one[0] === 442 && one[1] === 0 && one[2] === 0));
  assert.ok(!spots(copy, [wall, bottom, { lo: [482, 0, 0], hi: [500, 100, 400] }]).some((one) => one[0] === 442 && one[1] === 0 && one[2] === 0));
  // Moved out of line in depth, it is brought back level with its twin.
  assert.ok(spots({ lo: [40, 30, 25], hi: [58, 130, 425] }, [wall, bottom]).some((one) => one[0] === 442 && one[1] === -30 && one[2] === -25));
  assert.ok(spots(copy, [wall, bottom]).every((one) => one[1] === 0)); // never stood on top of itself
  assert.deepEqual(spots(copy, [bottom]), []);
});
