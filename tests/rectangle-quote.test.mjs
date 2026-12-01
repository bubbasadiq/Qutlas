import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateRectangleQuote } from '../app/lib/rectangle-quote.ts';

const rate = {
  stockWidthMm: 1200, stockLengthMm: 2400, edgeMarginMm: 10, kerfMm: 4,
  allowRotation: true, maxQuantity: 100, maxCutLengthMm: 1_000_000,
  sheetPriceMinor: '100000', cutPriceMinorPerMetre: '300',
  setupPriceMinor: '5000', deliveryPriceMinor: '1000',
  minimumSubtotalMinor: '0', taxBps: 750,
};

test('prices whole stock sheets, perimeter cuts, setup, delivery and tax', () => {
  assert.deepEqual(calculateRectangleQuote(rate, { widthMm: 500, lengthMm: 1000, quantity: 5 }), {
    piecesPerSheet: 4, sheets: 2, cutLengthMm: '15000', materialMinor: '200000',
    cuttingMinor: '4500', setupMinor: '5000', deliveryMinor: '1000',
    subtotalMinor: '210500', taxMinor: '15788', totalMinor: '226288',
  });
});

test('accounts for kerf, margins, rotation and whole sheets', () => {
  const input = { widthMm: 700, lengthMm: 1000, quantity: 3 };
  assert.equal(calculateRectangleQuote(rate, input).piecesPerSheet, 3);
  assert.equal(calculateRectangleQuote({ ...rate, allowRotation: false }, input).piecesPerSheet, 2);
  assert.throws(() => calculateRectangleQuote({ ...rate, edgeMarginMm: 600 }, input), /no usable material/);
  assert.throws(() => calculateRectangleQuote(rate, { ...input, widthMm: 3000 }), /does not fit/);
  assert.equal(calculateRectangleQuote({ ...rate, kerfMm: 4, stockWidthMm: 1000, stockLengthMm: 1000, edgeMarginMm: 0 }, { widthMm: 500, lengthMm: 500, quantity: 2 }).sheets, 2);
});

test('rounds cutting and tax up and applies minimum before delivery', () => {
  const result = calculateRectangleQuote({ ...rate, sheetPriceMinor: '1', cutPriceMinorPerMetre: '1', setupPriceMinor: '0', minimumSubtotalMinor: '100', deliveryPriceMinor: '5', taxBps: 1 }, { widthMm: 1, lengthMm: 1, quantity: 1 });
  assert.equal(result.cuttingMinor, '1');
  assert.equal(result.subtotalMinor, '105');
  assert.equal(result.taxMinor, '1');
  assert.equal(result.totalMinor, '106');
});

test('rejects invalid quantities, dimensions, rates and cutting limits', () => {
  for (const request of [{ widthMm: -1, lengthMm: 1, quantity: 1 }, { widthMm: 1.5, lengthMm: 1, quantity: 1 }, { widthMm: 1, lengthMm: 1, quantity: 0 }, { widthMm: 1, lengthMm: 1, quantity: 101 }]) {
    assert.throws(() => calculateRectangleQuote(rate, request));
  }
  assert.throws(() => calculateRectangleQuote({ ...rate, sheetPriceMinor: '0' }, { widthMm: 1, lengthMm: 1, quantity: 1 }), /greater than zero/);
  assert.throws(() => calculateRectangleQuote({ ...rate, taxBps: -1 }, { widthMm: 1, lengthMm: 1, quantity: 1 }), /Tax/);
  assert.throws(() => calculateRectangleQuote({ ...rate, maxCutLengthMm: 3 }, { widthMm: 1, lengthMm: 1, quantity: 1 }), /cutting exceeds/);
});
