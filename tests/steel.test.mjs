import assert from 'node:assert/strict';
import test from 'node:test';
import { addWorkingDays, lagosDay, nextCutDay, packBars, partsThatFit, quarterSheets, quoteOrder } from '../app/lib/steel-price.ts';
import { lineErrors, sections } from '../app/lib/steel.ts';
import { steelRates as r } from '../app/lib/steel-rates.ts';

const now = new Date('2026-12-15T08:00:00Z'); // Tuesday 9am Lagos
const opts = { primer: false, delivery: 'collect' };
const up = (1 + r.contingency) * (1 + r.margin) * (1 + r.vat);
const rect = { type: 'sheet', thickness: 2, shape: 'rectangle', width: 500, length: 600, holes: 0, holeDiameter: 10, bends: 0, quantity: 1 };
const angle = { type: 'length', sectionId: 'angle-50x50x5', length: 1500, ends: 'square', holes: 0, quantity: 3 };

test('section weights follow mild steel density', () => {
  assert.equal(sections.find((s) => s.id === 'angle-50x50x5').kgPerM, 3.729);
  assert.equal(sections.find((s) => s.id === 'tube-50x50x2').kgPerM, 3.014);
});

test('packs pieces onto 6m lengths, allowing for the saw blade', () => {
  assert.equal(packBars([1500, 1500, 1500, 1500], 6000, 3).bars, 2);
  assert.deepEqual(packBars([1500, 1500, 1500], 6000, 3), { bars: 1, offcuts: [1491], cuts: 3 });
  assert.deepEqual(packBars([6000, 6000], 6000, 3), { bars: 2, offcuts: [0, 0], cuts: 0 });
});

test('lengths are bought whole and lines of the same size share lengths', () => {
  const q = quoteOrder([angle, { ...angle, length: 1400, quantity: 1 }], opts, now);
  assert.equal(q.buying.length, 1);
  assert.match(q.buying[0], /1 length of 6m/);
  const kg = 6 * 3.729;
  const steelCost = q.lines.reduce((sum, line) => sum + line.materialCost, 0);
  assert.ok(Math.abs(steelCost - kg * r.materialPerKg.angle) < 0.01);
  assert.ok(Math.abs(q.weightKg - kg) < 0.001);
});

test('sheet is bought in quarter sheets, never less than the largest part needs', () => {
  assert.match(quoteOrder([rect], opts, now).buying[0], /1 quarter sheet/);
  assert.match(quoteOrder([{ ...rect, width: 1000, length: 1200 }], opts, now).buying[0], /2 quarter sheets/);
  assert.match(quoteOrder([{ ...rect, width: 1220, length: 2440 }], opts, now).buying[0], /1 full sheet$/);
});

test('each machine used adds one booking and transport, plus the market trip', () => {
  const q = quoteOrder([rect], opts, now);
  assert.deepEqual(q.machines, ['cutter']);
  const quarterKg = (1.22 * 2.44 / 4) * 2 * 7.85;
  const expected = r.sourcing.trip + quarterKg * r.sourcing.handlingPerKg + r.machines.cutter.booking * r.bookingShare + r.machines.cutter.transport;
  assert.ok(Math.abs(q.setupCost - expected) < 0.01);
  assert.equal(q.setup, Math.ceil((expected * up) / 10) * 10);
  const bent = quoteOrder([{ ...rect, bends: 2 }, angle], opts, now);
  assert.deepEqual(bent.machines, ['cutter', 'saw', 'brake']);
});

test('uncut full sheets and full lengths need no machine', () => {
  const q = quoteOrder([{ ...rect, width: 1220, length: 2440 }, { ...angle, length: 6000, quantity: 2 }], opts, now);
  assert.deepEqual(q.machines, []);
  assert.equal(q.setupCost, r.sourcing.trip + q.weightKg * r.sourcing.handlingPerKg);
});

test('line prices carry contingency, margin and VAT', () => {
  const q = quoteOrder([rect], opts, now);
  const line = q.lines[0];
  assert.equal(line.price, Math.ceil(((line.materialCost + line.processCost) * up) / 10) * 10);
  assert.ok(line.processCost > 0);
});

test('mitres cost more than square ends', () => {
  const square = quoteOrder([angle], opts, now).lines[0];
  const mitred = quoteOrder([{ ...angle, ends: 'mitre-both' }], opts, now).lines[0];
  assert.ok(mitred.price > square.price);
});

test('rejects parts that do not fit or cannot be made', () => {
  assert.ok(lineErrors({ ...rect, width: 1300, length: 2500 }).length);
  assert.ok(lineErrors({ ...rect, thickness: 8, bends: 2 }).length);
  assert.ok(lineErrors({ ...angle, length: 6500 }).length);
  assert.ok(lineErrors({ ...rect, bends: Number.NaN }).length);
  assert.deepEqual(lineErrors(rect), []);
});

test('working days skip weekends and late orders start the next day', () => {
  assert.equal(addWorkingDays(new Date(Date.UTC(2026, 11, 18)), 1).getUTCDay(), 1);
  assert.equal(lagosDay(now, 12).getUTCDate(), 15);
  assert.equal(lagosDay(new Date('2026-12-15T12:00:00Z'), 12).getUTCDate(), 16); // 1pm Lagos
});

test('lead time allows buying, each machine and a reserve day', () => {
  const q = quoteOrder([{ ...rect, bends: 1 }], { primer: true, delivery: 'abuja' }, now);
  assert.equal(q.workDays, r.days.sourcing + 2 * r.days.perMachine + r.days.buffer + r.days.primer);
  assert.ok(q.arrivalDate > q.readyDate);
});

test('the total covers delivery and the Paystack fee, in steps of ₦5', () => {
  const q = quoteOrder([rect, angle], { primer: true, delivery: 'abuja' }, now);
  assert.deepEqual(q.errors, []);
  assert.equal(q.total % 5, 0);
  const beforeFee = q.goods + q.delivery;
  assert.ok(q.total - Math.min(q.total * 0.015 + 100, 2000) >= beforeFee - 0.5);
});

test('orders over a tonne get no instant delivery price', () => {
  const heavy = { ...rect, thickness: 12, width: 1220, length: 2440, quantity: 20 };
  assert.equal(quoteOrder([heavy], { primer: false, delivery: 'abuja' }, now).delivery, null);
});

test('no date lands on a fixed public holiday', async () => {
  const { addWorkingDays } = await import('../app/lib/steel-price.ts');
  const day = (date) => date.toISOString().slice(0, 10);
  assert.equal(day(addWorkingDays(new Date('2026-12-24T00:00:00Z'), 1)), '2026-12-28');
  assert.equal(day(addWorkingDays(new Date('2026-12-31T00:00:00Z'), 1)), '2027-01-04');
});

test('sheet is bought for parts as they are laid out, not by area alone', () => {
  const sheets = (a, b, count) => quarterSheets([{ a, b, count }]);
  assert.equal(sheets(500, 1000, 1), 1); // lies across a quarter sheet
  assert.equal(sheets(610, 1220, 4), 4); // four quarters make one sheet
  assert.equal(sheets(1220, 2440, 3), 12);
  assert.equal(sheets(240, 400, 20), 3);
  assert.equal(sheets(620, 1250, 20), 80); // only one of these comes out of each sheet
  assert.equal(partsThatFit(240, 400, 1220, 610), 6);
  assert.equal(quarterSheets([{ a: 1000, b: 1200, count: 1 }, { a: 200, b: 600, count: 2 }]), 2); // the small ones use the offcut
});

test('a bigger part never needs less sheet', () => {
  for (const count of [1, 7, 20, 100]) {
    let last = 0;
    for (let width = 50; width <= 1220; width += 10) {
      const now = quarterSheets([{ a: width, b: 400, count }]);
      assert.ok(now >= last, `${count} of ${width} x 400`);
      last = now;
    }
  }
});

test('each part price times its quantity is exactly what is charged', () => {
  for (const quantity of [1, 2, 3, 5, 7, 12, 20, 33, 75, 500]) {
    for (const delivery of ['collect', 'abuja']) {
      const lines = [{ ...rect, quantity }, { ...angle, quantity: 7 }];
      const q = quoteOrder(lines, { primer: true, delivery }, now);
      q.lines.forEach((line, index) => assert.equal(line.unitPrice * lines[index].quantity, line.charged));
      assert.equal(q.lines.reduce((sum, line) => sum + line.charged, 0) + q.primer + (q.delivery ?? 0), q.total);
      const one = quoteOrder([lines[0]], opts, now);
      assert.equal(one.lines[0].unitPrice * quantity, one.total);
    }
  }
});

test('small orders share the weekly cut day and pay for the part of it they use', () => {
  const plates = (quantity) => ({ ...rect, thickness: 3, width: 240, length: 400, holes: 4, holeDiameter: 14, quantity });
  const shared = { ...opts, shared: true };
  const one = quoteOrder([plates(1)], shared, now);
  const alone = quoteOrder([plates(1)], opts, now);
  assert.ok(one.total < alone.total * 0.75);
  assert.equal(one.cutDay.getUTCDay(), r.sharedDay.weekday);
  assert.ok(one.readyDate > one.cutDay);
  assert.equal(one.dayShare, r.sharedDay.share);
  // Big jobs fill a booking of their own, with no sudden jump on the way there.
  let last = 0;
  for (let quantity = 1; quantity <= 60; quantity += 1) {
    const total = quoteOrder([plates(quantity)], shared, now).total;
    assert.ok(total >= last, `total for ${quantity}`);
    assert.ok(total <= quoteOrder([plates(quantity)], opts, now).total);
    last = total;
  }
  assert.equal(quoteOrder([plates(200)], shared, now).cutDay, null);
});

test('a cut day on a public holiday moves to the next working day', () => {
  assert.equal(nextCutDay(new Date('2026-12-21T00:00:00Z'), 5).toISOString().slice(0, 10), '2026-12-28'); // Friday 25 December
});
