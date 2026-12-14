import assert from 'node:assert/strict';
import test from 'node:test';
import { addWorkingDays, lagosDay, lineErrors, packBars, quoteLengthLine, quoteOrder, quoteSheetLine, sections } from '../app/lib/steel.ts';
import { steelRates } from '../app/lib/steel-rates.ts';

const rect = { type: 'sheet', thickness: 2, shape: 'rectangle', width: 500, length: 1000, holes: 0, holeDiameter: 10, bends: 0, quantity: 1 };
const angle = { type: 'length', sectionId: 'angle-50x50x5', length: 1500, ends: 'square', holes: 0, quantity: 4 };

test('section weights follow mild steel density', () => {
  const a = sections.find((s) => s.id === 'angle-50x50x5');
  assert.equal(a.kgPerM, 3.729); // (2*50-5)*5*7.85/1000
  const t = sections.find((s) => s.id === 'tube-50x50x2');
  assert.equal(t.kgPerM, 3.014);
});

test('packs pieces onto 6m lengths, allowing for the saw blade', () => {
  const packed = packBars([1500, 1500, 1500, 1500], 6000, 3);
  assert.equal(packed.bars, 2); // kerf means the fourth piece no longer fits
  const tight = packBars([1500, 1500, 1500], 6000, 3);
  assert.equal(tight.bars, 1);
  assert.equal(tight.cuts, 3);
});

test('full lengths need no cutting', () => {
  const packed = packBars([6000, 6000], 6000, 3);
  assert.deepEqual(packed, { bars: 2, offcuts: [0, 0], cuts: 0 });
});

test('a sheet part is priced from material with nesting allowance, cutting and setup', () => {
  const q = quoteSheetLine(rect);
  const kgPerM2 = 2 * 7.85;
  const material = 0.5 * 1.15 * kgPerM2 * steelRates.materialPerKg.sheet;
  const process = 3 * 600 + 1 * 150 + 1000;
  assert.ok(Math.abs(q.materialCost - material) < 0.01);
  assert.ok(Math.abs(q.processCost - process) < 0.01);
  assert.equal(q.price, Math.ceil(((material + process) * 1.25 * 1.075) / 10) * 10);
  assert.ok(Math.abs(q.weightKg - 7.85) < 0.001);
});

test('a full sheet is sold without cutting or nesting allowance', () => {
  const q = quoteSheetLine({ ...rect, width: 1220, length: 2440 });
  assert.equal(q.stockNote, '1 full sheet, no cutting');
  assert.equal(q.processCost, steelRates.setupPerLine);
});

test('short offcuts are charged as scrap, long ones are not', () => {
  const short = quoteLengthLine({ ...angle, length: 2800, quantity: 2 }); // 6000 - 5600 - 6 = 394mm scrap
  assert.match(short.stockNote, /394mm scrap charged/);
  const long = quoteLengthLine({ ...angle, length: 1000, quantity: 2 });
  assert.match(long.stockNote, /offcuts over 600mm kept/);
});

test('mitres cost more than square ends', () => {
  const square = quoteLengthLine(angle);
  const mitred = quoteLengthLine({ ...angle, ends: 'mitre-both' });
  assert.ok(mitred.price > square.price);
});

test('rejects parts that do not fit or cannot be made', () => {
  assert.ok(lineErrors({ ...rect, width: 1300, length: 2500 }).length);
  assert.ok(lineErrors({ ...rect, thickness: 8, bends: 2 }).length);
  assert.ok(lineErrors({ ...angle, length: 6500 }).length);
  assert.deepEqual(lineErrors(rect), []);
});

test('working days skip weekends and late orders start the next day', () => {
  const friday = new Date(Date.UTC(2026, 11, 18));
  assert.equal(addWorkingDays(friday, 1).getUTCDay(), 1);
  const mondayMorning = new Date('2026-12-14T08:00:00Z'); // 9am Lagos
  assert.equal(lagosDay(mondayMorning, 14).getUTCDate(), 14);
  const mondayEvening = new Date('2026-12-14T15:00:00Z'); // 4pm Lagos
  assert.equal(lagosDay(mondayEvening, 14).getUTCDate(), 15);
});

test('an order adds primer, Abuja delivery and the Paystack fee, rounded up to ₦100', () => {
  const now = new Date('2026-12-14T08:00:00Z');
  const q = quoteOrder([rect, angle], { primer: true, delivery: 'abuja' }, now);
  assert.deepEqual(q.errors, []);
  assert.equal(q.delivery, 5000);
  assert.equal(q.total % 100, 0);
  const beforeFee = q.goods + q.delivery;
  // what is left after Paystack takes its fee still covers the order
  assert.ok(q.total - Math.min(q.total * 0.015 + 100, 2000) >= beforeFee - 0.5);
  assert.ok(q.arrivalDate > q.readyDate);
});

test('orders too heavy for standard delivery have no instant delivery price', () => {
  const heavy = { ...rect, thickness: 12, width: 1220, length: 2440, quantity: 20 };
  const q = quoteOrder([heavy], { primer: false, delivery: 'abuja' });
  assert.equal(q.delivery, null);
});
