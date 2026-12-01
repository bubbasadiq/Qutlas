import assert from 'node:assert/strict';
import test from 'node:test';
import { parseQuoteTemplate, previewQuoteTemplate } from '../app/lib/quote-template.ts';

const draft = {
  material: 'wood', name: 'Board', grade: 'Plywood', thicknessMm: 18,
  currency: 'ngn', region: 'Abuja', validityHours: 24, terms: 'Example draft terms.',
  rate: {
    stockWidthMm: 1200, stockLengthMm: 2400, edgeMarginMm: 10, kerfMm: 4,
    allowRotation: true, maxQuantity: 100, maxCutLengthMm: 1_000_000,
    sheetPriceMinor: '100000', cutPriceMinorPerMetre: '300', setupPriceMinor: '5000',
    deliveryPriceMinor: '1000', minimumSubtotalMinor: '0', taxBps: 750,
  },
};

test('validates and normalizes a draft before calculating a preview', () => {
  assert.equal(parseQuoteTemplate(draft).currency, 'NGN');
  assert.equal(previewQuoteTemplate(draft, { widthMm: 500, lengthMm: 1000, quantity: 5 }).totalMinor, '226288');
});

test('rejects missing commercial terms and malformed rates', () => {
  for (const input of [
    { ...draft, terms: '' },
    { ...draft, material: 'plastic' },
    { ...draft, validityHours: 0 },
    { ...draft, currency: 'N' },
    { ...draft, thicknessMm: 1.5 },
    { ...draft, rate: { ...draft.rate, allowRotation: 'yes' } },
    { ...draft, rate: { ...draft.rate, sheetPriceMinor: '-1' } },
  ]) assert.throws(() => parseQuoteTemplate(input));
});
