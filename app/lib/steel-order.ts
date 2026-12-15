// How a steel order is described in emails, receipts and WhatsApp. Shared by the site and the order server,
// so both always say the same thing.
import { formatDay, formatNaira, quoteOrder, type CutLine, type LengthLine, type OrderOptions, type OrderQuote, type SheetLine } from './steel.ts';
import { steelRates } from './steel-rates.ts';

export type Customer = { name: string; email: string; phone: string; address: string; notes: string };

// Customers see one price per part. Buying, machine bookings and the payment fee are shared across the parts
// by value, so the parts add up to the total.
export function partPrices(order: OrderQuote) {
  const partsTotal = order.total - order.primer - (order.delivery ?? 0);
  const base = order.lines.reduce((sum, line) => sum + line.price, 0) || 1;
  const shares = order.lines.map((line) => Math.round((partsTotal * line.price) / base / 10) * 10);
  const allButLast = shares.slice(0, -1).reduce((sum, share) => sum + share, 0);
  return { partsTotal, prices: shares.map((share, index) => (index === shares.length - 1 ? partsTotal - allButLast : share)) };
}

export function orderText(order: OrderQuote, options: OrderOptions, reference: string) {
  const { prices } = partPrices(order);
  return [
    `Steel order ${reference}`,
    ...order.lines.map((line, index) => `${index + 1}. ${line.title}: ${line.detail}. ${formatNaira(prices[index])}`),
    options.primer ? `Red oxide primer: ${formatNaira(order.primer)}` : 'Finish: as supplied, no primer',
    options.delivery === 'abuja' ? `Delivery in Abuja: ${order.delivery === null ? 'to be confirmed' : formatNaira(order.delivery)}` : 'Collection from the Qutlas workshop',
    `Total: ${formatNaira(order.total)}, including VAT`,
    'Offcuts come with the order.',
    `${options.delivery === 'abuja' ? 'Delivery' : 'Ready to collect'}: ${formatDay(order.arrivalDate)}`,
  ].join('\n');
}

export function costCheck(order: OrderQuote) {
  return [
    ...order.lines.map((line, index) => `${index + 1}. steel ${formatNaira(line.materialCost)}, machine work ${formatNaira(line.processCost)} (cost)`),
    `Market trip, handling and bookings: ${formatNaira(order.setupCost)} (cost)`,
    `Estimated cost for the tracker: ${formatNaira(order.setupCost + order.lines.reduce((sum, line) => sum + line.materialCost + line.processCost, 0))}`,
    `Promised for: ${formatDay(order.arrivalDate)}`,
    `Steel to buy: ${order.buying.join('; ')}. About ${Math.round(order.weightKg)}kg delivered.`,
    `Machines to book: ${order.machines.length ? order.machines.map((id) => steelRates.machines[id].name).join(', ') : 'none'}`,
    `Rates dated ${steelRates.updated}. Contingency ${steelRates.contingency * 100}%, margin ${steelRates.margin * 100}%.`,
  ].join('\n');
}

export function canOrder(order: OrderQuote, lineCount: number) {
  return lineCount > 0 && !order.belowMinimum && order.delivery !== null && order.errors.length === 0;
}

// Checks a cut list sent from a browser before it is priced. Returns null when anything is malformed.
export function parseOrder(body: unknown): { lines: CutLine[]; options: OrderOptions; customer: Customer } | null {
  if (!body || typeof body !== 'object') return null;
  const { lines, options, customer } = body as Record<string, unknown>;
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 60) return null;
  const num = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
  const str = (value: unknown, max: number) => typeof value === 'string' && value.length <= max;
  const clean: CutLine[] = [];
  for (const raw of lines as Record<string, unknown>[]) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.type === 'sheet') {
      if (!num(raw.thickness, 0, 100) || !['rectangle', 'disc'].includes(raw.shape as string) || !num(raw.width, 0, 100000) || !num(raw.length, 0, 100000)
        || !num(raw.holes, 0, 10000) || !num(raw.holeDiameter, 0, 10000) || !num(raw.bends, 0, 100) || !num(raw.quantity, 1, 100000)) return null;
      const line: SheetLine = { type: 'sheet', thickness: raw.thickness as number, shape: raw.shape as SheetLine['shape'], width: raw.width as number, length: raw.length as number, holes: raw.holes as number, holeDiameter: raw.holeDiameter as number, bends: raw.bends as number, quantity: raw.quantity as number };
      clean.push(line);
    } else if (raw.type === 'length') {
      if (!str(raw.sectionId, 40) || !num(raw.length, 0, 100000) || !['square', 'mitre-one', 'mitre-both'].includes(raw.ends as string)
        || !num(raw.holes, 0, 10000) || !num(raw.quantity, 1, 100000)) return null;
      const line: LengthLine = { type: 'length', sectionId: raw.sectionId as string, length: raw.length as number, ends: raw.ends as LengthLine['ends'], holes: raw.holes as number, quantity: raw.quantity as number };
      clean.push(line);
    } else return null;
  }
  const o = options as Record<string, unknown> | undefined;
  if (!o || typeof o.primer !== 'boolean' || !['collect', 'abuja'].includes(o.delivery as string)) return null;
  const c = customer as Record<string, unknown> | undefined;
  if (!c || !str(c.name, 120) || !str(c.email, 200) || !str(c.phone, 40) || !str(c.address, 500) || !str(c.notes, 2000)) return null;
  const person: Customer = { name: (c.name as string).trim(), email: (c.email as string).trim(), phone: (c.phone as string).trim(), address: (c.address as string).trim(), notes: (c.notes as string).trim() };
  if (!person.name || !/^\S+@\S+\.\S+$/.test(person.email) || person.phone.replace(/\D/g, '').length < 10) return null;
  if (o.delivery === 'abuja' && !person.address) return null;
  return { lines: clean, options: { primer: o.primer as boolean, delivery: o.delivery as OrderOptions['delivery'] }, customer: person };
}

export { quoteOrder };
