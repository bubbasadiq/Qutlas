export type RectangleRate = {
  stockWidthMm: number;
  stockLengthMm: number;
  edgeMarginMm: number;
  kerfMm: number;
  allowRotation: boolean;
  maxQuantity: number;
  maxCutLengthMm: number;
  sheetPriceMinor: string;
  cutPriceMinorPerMetre: string;
  setupPriceMinor: string;
  deliveryPriceMinor: string;
  minimumSubtotalMinor: string;
  taxBps: number;
};

export type RectangleRequest = {
  widthMm: number;
  lengthMm: number;
  quantity: number;
};

export type RectangleQuote = {
  piecesPerSheet: number;
  sheets: number;
  cutLengthMm: string;
  materialMinor: string;
  cuttingMinor: string;
  setupMinor: string;
  deliveryMinor: string;
  subtotalMinor: string;
  taxMinor: string;
  totalMinor: string;
};

const MAX_DIMENSION_MM = 100_000;
const MAX_QUANTITY = 100_000;
const MAX_PRICE_MINOR = 1_000_000_000_000n;

function integer(value: number, name: string, minimum: number, maximum: number) {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be a whole number between ${minimum} and ${maximum}.`);
  }
}

function money(value: string, name: string) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d{0,12})$/.test(value)) {
    throw new Error(`${name} must be a non-negative integer in minor currency units.`);
  }
  const parsed = BigInt(value);
  if (parsed > MAX_PRICE_MINOR) throw new Error(`${name} exceeds the supported limit.`);
  return parsed;
}

function ceilDivide(numerator: bigint, denominator: bigint) {
  return (numerator + denominator - 1n) / denominator;
}

export function calculateRectangleQuote(rate: RectangleRate, request: RectangleRequest): RectangleQuote {
  integer(rate.stockWidthMm, 'Stock width', 1, MAX_DIMENSION_MM);
  integer(rate.stockLengthMm, 'Stock length', 1, MAX_DIMENSION_MM);
  integer(rate.edgeMarginMm, 'Edge margin', 0, MAX_DIMENSION_MM);
  integer(rate.kerfMm, 'Kerf', 0, MAX_DIMENSION_MM);
  integer(rate.maxQuantity, 'Maximum quantity', 1, MAX_QUANTITY);
  integer(rate.maxCutLengthMm, 'Maximum cut length', 1, 100_000_000_000);
  integer(rate.taxBps, 'Tax', 0, 100_000);
  if (typeof rate.allowRotation !== 'boolean') throw new Error('Rotation must be explicitly configured.');
  integer(request.widthMm, 'Piece width', 1, MAX_DIMENSION_MM);
  integer(request.lengthMm, 'Piece length', 1, MAX_DIMENSION_MM);
  integer(request.quantity, 'Quantity', 1, rate.maxQuantity);

  const sheetPrice = money(rate.sheetPriceMinor, 'Sheet price');
  const cutRate = money(rate.cutPriceMinorPerMetre, 'Cutting rate');
  const setup = money(rate.setupPriceMinor, 'Setup charge');
  const delivery = money(rate.deliveryPriceMinor, 'Delivery charge');
  const minimum = money(rate.minimumSubtotalMinor, 'Minimum subtotal');
  if (sheetPrice === 0n) throw new Error('Sheet price must be greater than zero.');

  const usableWidth = rate.stockWidthMm - 2 * rate.edgeMarginMm;
  const usableLength = rate.stockLengthMm - 2 * rate.edgeMarginMm;
  if (usableWidth <= 0 || usableLength <= 0) throw new Error('Stock edge margins leave no usable material.');
  const fit = (width: number, length: number) =>
    Math.floor((usableWidth + rate.kerfMm) / (width + rate.kerfMm)) *
    Math.floor((usableLength + rate.kerfMm) / (length + rate.kerfMm));
  const piecesPerSheet = Math.max(fit(request.widthMm, request.lengthMm),
    rate.allowRotation ? fit(request.lengthMm, request.widthMm) : 0);
  if (piecesPerSheet < 1) throw new Error('The requested piece does not fit the configured stock.');

  const cutLength = 2n * (BigInt(request.widthMm) + BigInt(request.lengthMm)) * BigInt(request.quantity);
  if (cutLength > BigInt(rate.maxCutLengthMm)) throw new Error('The requested cutting exceeds the configured limit.');

  const sheets = Math.ceil(request.quantity / piecesPerSheet);
  const material = BigInt(sheets) * sheetPrice;
  const cutting = ceilDivide(cutLength * cutRate, 1000n);
  const workSubtotal = material + cutting + setup;
  const subtotal = (workSubtotal < minimum ? minimum : workSubtotal) + delivery;
  const tax = ceilDivide(subtotal * BigInt(rate.taxBps), 10_000n);

  return {
    piecesPerSheet,
    sheets,
    cutLengthMm: cutLength.toString(),
    materialMinor: material.toString(),
    cuttingMinor: cutting.toString(),
    setupMinor: setup.toString(),
    deliveryMinor: delivery.toString(),
    subtotalMinor: subtotal.toString(),
    taxMinor: tax.toString(),
    totalMinor: (subtotal + tax).toString(),
  };
}
