import { calculateRectangleQuote, type RectangleRate, type RectangleRequest } from './rectangle-quote.ts';

export type QuoteTemplate = {
  material: 'steel' | 'wood' | 'granite';
  name: string;
  grade: string;
  thicknessMm: number;
  currency: string;
  region: string;
  validityHours: number;
  terms: string;
  rate: RectangleRate;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, name: string, maximum: number): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > maximum) {
    throw new Error(`${name} must be provided and be at most ${maximum} characters.`);
  }
  return value.trim();
}

function requiredNumber(value: unknown, name: string, minimum: number, maximum: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be a whole number between ${minimum} and ${maximum}.`);
  }
  return value;
}

export function parseQuoteTemplate(value: unknown): QuoteTemplate {
  if (!isRecord(value) || !isRecord(value.rate)) throw new Error('A quotation template and rate are required.');
  const { material } = value;
  if (material !== 'steel' && material !== 'wood' && material !== 'granite') throw new Error('Choose a supported material.');
  const currency = requiredText(value.currency, 'Currency', 3).toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Currency must be a three-letter code.');
  const r = value.rate;
  if (typeof r.allowRotation !== 'boolean') throw new Error('Rotation must be explicitly configured.');
  const rate: RectangleRate = {
    stockWidthMm: requiredNumber(r.stockWidthMm, 'Stock width', 1, 100_000),
    stockLengthMm: requiredNumber(r.stockLengthMm, 'Stock length', 1, 100_000),
    edgeMarginMm: requiredNumber(r.edgeMarginMm, 'Edge margin', 0, 100_000),
    kerfMm: requiredNumber(r.kerfMm, 'Kerf', 0, 100_000),
    allowRotation: r.allowRotation,
    maxQuantity: requiredNumber(r.maxQuantity, 'Maximum quantity', 1, 100_000),
    maxCutLengthMm: requiredNumber(r.maxCutLengthMm, 'Maximum cut length', 4, 100_000_000_000),
    sheetPriceMinor: requiredText(r.sheetPriceMinor, 'Sheet price', 13),
    cutPriceMinorPerMetre: requiredText(r.cutPriceMinorPerMetre, 'Cutting rate', 13),
    setupPriceMinor: requiredText(r.setupPriceMinor, 'Setup charge', 13),
    deliveryPriceMinor: requiredText(r.deliveryPriceMinor, 'Delivery charge', 13),
    minimumSubtotalMinor: requiredText(r.minimumSubtotalMinor, 'Minimum subtotal', 13),
    taxBps: requiredNumber(r.taxBps, 'Tax', 0, 100_000),
  };
  calculateRectangleQuote(rate, { widthMm: 1, lengthMm: 1, quantity: 1 });
  return {
    material,
    name: requiredText(value.name, 'Template name', 120),
    grade: requiredText(value.grade, 'Material grade', 120),
    thicknessMm: requiredNumber(value.thicknessMm, 'Thickness', 1, 100_000),
    currency,
    region: requiredText(value.region, 'Delivery region', 120),
    validityHours: requiredNumber(value.validityHours, 'Validity hours', 1, 720),
    terms: requiredText(value.terms, 'Quote terms', 4000),
    rate,
  };
}

export function previewQuoteTemplate(value: unknown, request: RectangleRequest) {
  const template = parseQuoteTemplate(value);
  return calculateRectangleQuote(template.rate, request);
}
