// The Qutlas design assistant. Claude turns what a customer describes into steel members and plates, using only
// what Qutlas stocks. The server then checks the design, works out the cut list from it and prices it with the
// same engine as the steel page. Claude never sets a price.
import { formatDay, quoteOrder } from '../../app/lib/steel-price.ts';
import { lineErrors, sections, sheetGauges, type CutLine, type LengthLine, type SheetLine } from '../../app/lib/steel.ts';
import { partPrices } from '../../app/lib/steel-order.ts';
import { steelRates } from '../../app/lib/steel-rates.ts';

export type Vec = [number, number, number];
export type Member = { label: string; sectionId: string; from: Vec; to: Vec; ends: LengthLine['ends']; holes: number };
export type Plate = { label: string; thickness: number; plane: 'xy' | 'xz' | 'yz'; origin: Vec; width: number; height: number; holes: number; holeDiameter: number; bends: number };
export type Design = { title: string; summary: string; assumptions: string[]; units: number; needsEngineer: boolean; engineerReason: string; members: Member[]; plates: Plate[] };

export type Turn = { role: 'user' | 'assistant'; text: string };
export type DesignRequest = { turns: Turn[]; image?: { mediaType: string; data: string } };

export type DesignReply =
  | { kind: 'question'; question: string; options: string[] }
  | { kind: 'refer'; message: string }
  | {
      kind: 'design';
      design: Design;
      lines: CutLine[];
      parts: { label: string; detail: string; quantity: number; price: number }[];
      total: number;
      readyBy: string;
      deliveredBy: string;
      weightKg: number;
      note: string;
    };

const sectionList = sections.map((item) => `${item.id} (${item.label})`).join(', ');
const gaugeList = sheetGauges.map((item) => item.thickness).join(', ');

export const systemPrompt = `You are the design assistant on qutlas.com. Qutlas sells mild steel cut to size: it buys stock, cuts, drills, bends and delivers parts for customers to weld or assemble. You turn what a customer describes into a buildable steel design made only from Qutlas stock.

Stock you may use, by id:
Lengths: ${sectionList}.
Sheet and plate thicknesses in mm: ${gaugeList}. Sheets are at most ${steelRates.stock.sheet.width} x ${steelRates.stock.sheet.length}mm. Bends only up to ${steelRates.maxBendThickness}mm thick and ${steelRates.maxBendLength}mm long, up to 8 per plate.
No length may be longer than ${steelRates.stock.barLength}mm. Split longer runs into pieces and say they are welded.

How to answer:
- Call present_design when you can propose something buildable. Use sensible Nigerian fabrication practice (for example gate frames in 50 x 50 or 60 x 40 tube, infill in 20 x 20 or 25 x 25 tube about 120mm apart, burglary-proof bars in 20 x 20 tube or flat bar). Pick sizes yourself and list each assumption in plain words.
- Keep it economical. Each plate adds a booking on the plate cutter, and each bend a booking on the press brake, so use plates and bends only where the design needs them. Drill holes in bars rather than adding small plates.
- Coordinates are in millimetres. x runs left to right, y runs up, z runs front to back. Members are centrelines from one end to the other. Plates sit in a plane at an origin corner and extend width along the first axis of the plane and height along the second.
- Describe ONE unit. Put how many identical units the customer wants in units.
- Use labels like "Frame top", "Infill bar", "Leg". Members with the same section and length can share a label.
- Set needsEngineer true for anything that carries people or large loads or protects life: stairs, balconies, mezzanines, roof trusses, canopies wider than 3m, water tank stands, lifting gear. Still draw it, and say why in engineerReason.
- Call ask_customer only when a missing detail would change the design a lot (for example no size at all for a gate). Offer 2 to 4 short options. Ask at most one question at a time.
- Call refer_to_team when the request is not steel cut to size (granite, wood, glass, electrics, installation only) or is too complex to draw from members and plates.
- Write in plain, warm English. No jargon the customer would not use.`;

const vec = { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 };

export const tools = [
  {
    name: 'present_design',
    description: 'Propose a buildable design made only from Qutlas stock.',
    input_schema: {
      type: 'object',
      required: ['title', 'summary', 'assumptions', 'units', 'needsEngineer', 'engineerReason', 'members', 'plates'],
      properties: {
        title: { type: 'string', description: 'Short name, for example "Sliding gate, 4m".' },
        summary: { type: 'string', description: 'Two or three sentences describing the design to the customer.' },
        assumptions: { type: 'array', items: { type: 'string' } },
        units: { type: 'integer', minimum: 1, maximum: 500 },
        needsEngineer: { type: 'boolean' },
        engineerReason: { type: 'string' },
        members: {
          type: 'array',
          maxItems: 300,
          items: {
            type: 'object',
            required: ['label', 'sectionId', 'from', 'to', 'ends', 'holes'],
            properties: {
              label: { type: 'string' },
              sectionId: { type: 'string', enum: sections.map((item) => item.id) },
              from: vec,
              to: vec,
              ends: { type: 'string', enum: ['square', 'mitre-one', 'mitre-both'] },
              holes: { type: 'integer', minimum: 0, maximum: 50 },
            },
          },
        },
        plates: {
          type: 'array',
          maxItems: 60,
          items: {
            type: 'object',
            required: ['label', 'thickness', 'plane', 'origin', 'width', 'height', 'holes', 'holeDiameter', 'bends'],
            properties: {
              label: { type: 'string' },
              thickness: { type: 'number', enum: sheetGauges.map((item) => item.thickness) },
              plane: { type: 'string', enum: ['xy', 'xz', 'yz'] },
              origin: vec,
              width: { type: 'number' },
              height: { type: 'number' },
              holes: { type: 'integer', minimum: 0, maximum: 200 },
              holeDiameter: { type: 'number' },
              bends: { type: 'integer', minimum: 0, maximum: 8 },
            },
          },
        },
      },
    },
  },
  {
    name: 'ask_customer',
    description: 'Ask one short question when a missing detail would change the design a lot.',
    input_schema: { type: 'object', required: ['question', 'options'], properties: { question: { type: 'string' }, options: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4 } } },
  },
  {
    name: 'refer_to_team',
    description: 'Hand the request to the Qutlas team when it is not steel cut to size or cannot be drawn from members and plates.',
    input_schema: { type: 'object', required: ['message'], properties: { message: { type: 'string', description: 'A short, warm message to the customer saying the team will price it.' } } },
  },
];

const isVec = (value: unknown): value is Vec => Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 50000);
const length3 = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Checks a design and returns the problems in words Claude can fix.
export function designProblems(input: unknown): { design: Design | null; problems: string[] } {
  const raw = (input || {}) as Record<string, unknown>;
  const problems: string[] = [];
  const members = Array.isArray(raw.members) ? (raw.members as Record<string, unknown>[]) : [];
  const plates = Array.isArray(raw.plates) ? (raw.plates as Record<string, unknown>[]) : [];
  if (!members.length && !plates.length) problems.push('The design has no members or plates.');
  if (members.length > 300 || plates.length > 60) problems.push('Too many parts. Keep to 300 members and 60 plates.');
  const cleanMembers: Member[] = [];
  members.slice(0, 300).forEach((member, index) => {
    const name = `Member ${index + 1} (${String(member.label || '')})`;
    if (!sections.some((item) => item.id === member.sectionId)) return problems.push(`${name}: unknown section ${String(member.sectionId)}.`);
    if (!isVec(member.from) || !isVec(member.to)) return problems.push(`${name}: from and to must be three numbers in mm.`);
    const length = length3(member.from, member.to);
    if (length < 20) return problems.push(`${name}: shorter than 20mm.`);
    if (length > steelRates.stock.barLength) return problems.push(`${name}: ${Math.round(length)}mm is longer than a ${steelRates.stock.barLength}mm bar. Split it into pieces.`);
    cleanMembers.push({ label: String(member.label || 'Part').slice(0, 60), sectionId: member.sectionId as string, from: member.from, to: member.to, ends: (['square', 'mitre-one', 'mitre-both'].includes(member.ends as string) ? member.ends : 'square') as Member['ends'], holes: Math.max(0, Math.min(50, Math.round(Number(member.holes) || 0))) });
  });
  const cleanPlates: Plate[] = [];
  plates.slice(0, 60).forEach((plate, index) => {
    const name = `Plate ${index + 1} (${String(plate.label || '')})`;
    if (!sheetGauges.some((item) => item.thickness === plate.thickness)) return problems.push(`${name}: thickness must be one of ${gaugeList}.`);
    if (!['xy', 'xz', 'yz'].includes(plate.plane as string) || !isVec(plate.origin)) return problems.push(`${name}: needs a plane and an origin.`);
    const line = plateLine({ label: '', thickness: plate.thickness as number, plane: 'xy', origin: [0, 0, 0], width: Number(plate.width), height: Number(plate.height), holes: Math.round(Number(plate.holes) || 0), holeDiameter: Number(plate.holeDiameter) || 0, bends: Math.round(Number(plate.bends) || 0) }, 1);
    const errors = lineErrors(line);
    if (errors.length) return problems.push(`${name}: ${errors.join(' ')}`);
    cleanPlates.push({ label: String(plate.label || 'Plate').slice(0, 60), thickness: plate.thickness as number, plane: plate.plane as Plate['plane'], origin: plate.origin, width: Number(plate.width), height: Number(plate.height), holes: line.holes, holeDiameter: line.holeDiameter, bends: line.bends });
  });
  const units = Math.round(Number(raw.units) || 1);
  if (units < 1 || units > 500) problems.push('units must be between 1 and 500.');
  if (problems.length) return { design: null, problems };
  return {
    design: {
      title: String(raw.title || 'Your design').slice(0, 80),
      summary: String(raw.summary || '').slice(0, 800),
      assumptions: (Array.isArray(raw.assumptions) ? raw.assumptions : []).slice(0, 10).map((item) => String(item).slice(0, 200)),
      units,
      needsEngineer: Boolean(raw.needsEngineer),
      engineerReason: String(raw.engineerReason || '').slice(0, 300),
      members: cleanMembers,
      plates: cleanPlates,
    },
    problems,
  };
}

function plateLine(plate: Plate, quantity: number): SheetLine {
  return { type: 'sheet', thickness: plate.thickness, shape: 'rectangle', width: Math.round(Math.min(plate.width, plate.height)), length: Math.round(Math.max(plate.width, plate.height)), holes: plate.holes, holeDiameter: plate.holes ? Math.max(plate.holeDiameter, 5, plate.thickness) : 0, bends: plate.bends, quantity };
}

// The cut list follows from the drawing: identical pieces are grouped, then multiplied by the number of units.
export function cutListFor(design: Design) {
  const groups = new Map<string, { line: CutLine; labels: Set<string> }>();
  for (const member of design.members) {
    const length = Math.round(length3(member.from, member.to));
    const key = `L|${member.sectionId}|${length}|${member.ends}|${member.holes}`;
    const group = groups.get(key) ?? { line: { type: 'length', sectionId: member.sectionId, length, ends: member.ends, holes: member.holes, quantity: 0 } as LengthLine, labels: new Set<string>() };
    group.line.quantity += design.units;
    group.labels.add(member.label);
    groups.set(key, group);
  }
  for (const plate of design.plates) {
    const line = plateLine(plate, 0);
    const key = `S|${line.thickness}|${line.width}|${line.length}|${line.holes}|${line.holeDiameter}|${line.bends}`;
    const group = groups.get(key) ?? { line, labels: new Set<string>() };
    group.line.quantity += design.units;
    group.labels.add(plate.label);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({ line: group.line, label: [...group.labels].join(', ') }));
}

export function priceDesign(design: Design, now = new Date()): Extract<DesignReply, { kind: 'design' }> {
  const list = cutListFor(design);
  const lines = list.map((item) => item.line);
  const order = quoteOrder(lines, { primer: false, delivery: 'collect' }, now);
  const { prices } = partPrices(order);
  return {
    kind: 'design',
    design,
    lines,
    parts: order.lines.map((line, index) => ({ label: list[index].label, detail: `${line.title}: ${line.detail}`, quantity: lines[index].quantity, price: prices[index] })),
    total: order.total,
    readyBy: formatDay(order.readyDate),
    deliveredBy: formatDay(order.arrivalDate),
    weightKg: Math.round(order.weightKg),
    note: order.delivery === null
      ? 'Over a tonne, so delivery is priced separately.'
      : 'VAT included, plus delivery.',
  };
}

// Talks to Claude. callModel is passed in so tests can stand in for the API.
export type ModelCall = (body: Record<string, unknown>) => Promise<{ content: { type: string; name?: string; input?: unknown; id?: string; text?: string }[] }>;

export async function runDesign(request: DesignRequest, callModel: ModelCall, model: string, now = new Date()): Promise<DesignReply> {
  const turns = request.turns.slice(-12);
  const messages: Record<string, unknown>[] = turns.map((turn, index) => {
    const isLast = index === turns.length - 1;
    if (turn.role === 'user' && isLast && request.image) {
      return { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: request.image.mediaType, data: request.image.data } }, { type: 'text', text: turn.text || 'Here is a photo of what I want.' }] };
    }
    return { role: turn.role, content: turn.role === 'assistant' ? `My previous answer, as data: ${turn.text}` : turn.text };
  });

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await callModel({ model, max_tokens: 8000, system: systemPrompt, tools, tool_choice: { type: 'any' }, messages });
    const call = response.content.find((block) => block.type === 'tool_use');
    if (!call) return { kind: 'refer', message: 'Our team will look at this and reply with a price.' };
    const input = (call.input || {}) as Record<string, unknown>;
    if (call.name === 'ask_customer') {
      const options = (Array.isArray(input.options) ? input.options : []).slice(0, 4).map((item) => String(item).slice(0, 80));
      return { kind: 'question', question: String(input.question || '').slice(0, 300), options };
    }
    if (call.name === 'refer_to_team') return { kind: 'refer', message: String(input.message || 'Our team will price this for you.').slice(0, 500) };
    const { design, problems } = designProblems(input);
    if (design) return priceDesign(design, now);
    messages.push({ role: 'assistant', content: response.content });
    messages.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: call.id, is_error: true, content: `Fix these and call present_design again:\n${problems.slice(0, 20).join('\n')}` }] });
  }
  return { kind: 'refer', message: 'This one needs a closer look. Our team will draw it and reply with a price.' };
}

export function parseDesignRequest(body: unknown): DesignRequest | null {
  if (!body || typeof body !== 'object') return null;
  const { turns, image } = body as Record<string, unknown>;
  if (!Array.isArray(turns) || !turns.length || turns.length > 24) return null;
  const clean: Turn[] = [];
  for (const turn of turns as Record<string, unknown>[]) {
    if (!turn || (turn.role !== 'user' && turn.role !== 'assistant') || typeof turn.text !== 'string') return null;
    clean.push({ role: turn.role, text: turn.text.slice(0, turn.role === 'user' ? 2000 : 20000) });
  }
  if (clean[clean.length - 1].role !== 'user' || !clean[clean.length - 1].text.trim() && !image) return null;
  // Claude expects turns to alternate, starting with the customer.
  for (let index = 0; index < clean.length; index += 1) if (clean[index].role !== (index % 2 === 0 ? 'user' : 'assistant')) return null;
  let photo: DesignRequest['image'];
  if (image) {
    const { mediaType, data } = image as Record<string, unknown>;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mediaType as string) || typeof data !== 'string' || data.length > 5_500_000) return null;
    photo = { mediaType: mediaType as string, data };
  }
  return { turns: clean, image: photo };
}
