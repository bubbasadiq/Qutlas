// How a steel order is described in emails, receipts and WhatsApp. Only the order server uses it.
import type { CutLine, LengthLine, SheetLine } from './steel.ts';
import { formatDay, formatNaira, quoteOrder, type OrderOptions, type OrderQuote } from './steel-price.ts';
import { steelRates } from './steel-rates.ts';

const str = (value: unknown, max: number) => typeof value === 'string' && value.length <= max;

export type Customer = { name: string; email: string; phone: string; address: string; notes: string };

export function partPrices(order: OrderQuote) {
  const prices = order.lines.map((line) => line.charged);
  return { partsTotal: prices.reduce((sum, price) => sum + price, 0), prices };
}

// "₦10,155 each", or nothing for a single part.
export const eachPrice = (line: OrderQuote['lines'][number]) => (line.charged > line.unitPrice ? `${formatNaira(line.unitPrice)} each` : '');

export function orderText(order: OrderQuote, options: OrderOptions, reference: string) {
  const { prices } = partPrices(order);
  return [
    `Steel order ${reference}`,
    ...order.lines.map((line, index) => `${index + 1}. ${line.title}: ${line.detail}. ${eachPrice(line) ? `${eachPrice(line)}, ` : ''}${formatNaira(prices[index])}`),
    options.primer ? `Red oxide primer: ${formatNaira(order.primer)}` : 'Finish: as supplied, no primer',
    options.delivery === 'abuja' ? `Delivery: ${order.delivery === null ? 'to be confirmed' : formatNaira(order.delivery)}` : 'Collection from the Qutlas workshop',
    order.cutDay ? `Cut with other orders on ${formatDay(order.cutDay)}` : '',
    `Total: ${formatNaira(order.total)}, including VAT`,
    'Offcuts come with the order.',
    `${options.delivery === 'abuja' ? 'Delivered by' : 'Ready to collect'}: ${formatDay(order.arrivalDate)}`,
  ].filter(Boolean).join('\n');
}

export function costCheck(order: OrderQuote) {
  return [
    ...order.lines.map((line, index) => (line.title.startsWith('Joining') ? `${index + 1}. joining ${formatNaira(line.processCost)} (what we charge before VAT, not a cost)` : `${index + 1}. steel ${formatNaira(line.materialCost)}, machine work ${formatNaira(line.processCost)} (cost)`)),
    `Market trip, handling and bookings: ${formatNaira(order.setupCost)} (cost)`,
    `Estimated cost for the tracker: ${formatNaira(order.setupCost + order.lines.reduce((sum, line) => sum + line.materialCost + line.processCost, 0))}`,
    order.cutDay ? `SHARED CUT DAY ${formatDay(order.cutDay)}. This customer paid ${Math.round(order.dayShare * 100)}% of the trip and bookings. Hold it for that day and cut it with the others.` : 'Own booking.',
    `Promised for: ${formatDay(order.arrivalDate)}`,
    `Steel to buy: ${order.buying.join('; ')}. About ${Math.round(order.weightKg)}kg delivered.`,
    `Machines to book: ${order.machines.length ? order.machines.map((id) => steelRates.machines[id].name).join(', ') : 'none'}`,
    `Rates dated ${steelRates.updated}. Contingency ${steelRates.contingency * 100}%, margin ${steelRates.margin * 100}%.`,
  ].join('\n');
}

export function canOrder(order: OrderQuote, lineCount: number) {
  return lineCount > 0 && !order.belowMinimum && order.delivery !== null && order.errors.length === 0;
}

// Checks a cut list sent from a browser. Returns null when anything is malformed.
export function parseLines(lines: unknown): CutLine[] | null {
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 60) return null;
  const num = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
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
    } else if (raw.type === 'joining') {
      if (![raw.weld, raw.rivets, raw.holes, raw.wood].every((n) => num(n, 0, 1e7)) || raw.quantity !== 1) return null;
      clean.push({ type: 'joining', weld: raw.weld as number, rivets: raw.rivets as number, holes: raw.holes as number, wood: raw.wood as number, quantity: 1 });
    } else return null;
  }
  return clean;
}
export function parseOrder(body: unknown): { lines: CutLine[]; options: OrderOptions; customer: Customer } | null {
  if (!body || typeof body !== 'object') return null;
  const { lines, options, customer } = body as Record<string, unknown>;
  const clean = parseLines(lines);
  if (!clean) return null;
  const o = options as Record<string, unknown> | undefined;
  if (!o || typeof o.primer !== 'boolean' || !['collect', 'abuja'].includes(o.delivery as string) || !['boolean', 'undefined'].includes(typeof o.shared)) return null;
  const c = customer as Record<string, unknown> | undefined;
  if (!c || !str(c.name, 120) || !str(c.email, 200) || !str(c.phone, 40) || !str(c.address, 500) || !str(c.notes, 2000)) return null;
  const person: Customer = { name: (c.name as string).trim(), email: (c.email as string).trim(), phone: (c.phone as string).trim(), address: (c.address as string).trim(), notes: (c.notes as string).trim() };
  if (!person.name || !/^\S+@\S+\.\S+$/.test(person.email) || person.phone.replace(/\D/g, '').length < 10) return null;
  if (o.delivery === 'abuja' && !person.address) return null;
  return { lines: clean, options: { primer: o.primer as boolean, delivery: o.delivery as OrderOptions['delivery'], shared: Boolean(o.shared) }, customer: person };
}

// What we think the steel in a request comes to, to start the team's own price from. It is kept on the orders page and is never
// put in an email, since a reply would carry it to the customer.
export function guideFor(lines: CutLine[], now = new Date()): string {
  const options: OrderOptions = { primer: false, delivery: 'collect', shared: true };
  const order = quoteOrder(lines, options, now);
  if (order.errors.length || !order.lines.length) return '';
  return `Steel only, before delivery, primer and anything else in the drawing.\n${order.lines.map((line, i) => `${i + 1}. ${line.title}: ${line.detail}. ${eachPrice(line) ? `${eachPrice(line)}, ` : ''}${formatNaira(line.charged)}`).join('\n')}\nGuide price: ${formatNaira(order.total)}, including VAT\n\n${costCheck(order)}`;
}

export { quoteOrder };
