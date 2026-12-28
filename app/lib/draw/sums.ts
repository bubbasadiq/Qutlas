// Sums typed into a size box, and sizes in other units: 1200/2, 3*(40+10), 4ft 2in, 1.2m.
export type Unit = 'mm' | 'cm' | 'm' | 'in' | 'ft';
export const units: Record<Unit, { name: string; mm: number; places: number }> = { mm: { name: 'Millimetres', mm: 1, places: 1 }, cm: { name: 'Centimetres', mm: 10, places: 2 }, m: { name: 'Metres', mm: 1000, places: 4 }, in: { name: 'Inches', mm: 25.4, places: 3 }, ft: { name: 'Feet', mm: 304.8, places: 4 } };
export const isUnit = (one: unknown): one is Unit => typeof one === 'string' && Object.keys(units).includes(one);
export const shownIn = (mm: number, unit: Unit) => String(Number((mm / units[unit].mm).toFixed(units[unit].places)));

const deg = Math.PI / 180;
// Angles are in degrees. A size stays a size through a root, and an angle or a ratio is a plain number.
const works: Record<string, { by: (...n: number[]) => number; size?: boolean; many?: boolean }> = {
  sin: { by: (a) => Math.sin(a * deg) }, cos: { by: (a) => Math.cos(a * deg) }, tan: { by: (a) => Math.tan(a * deg) },
  asin: { by: (n) => Math.asin(n) / deg }, acos: { by: (n) => Math.acos(n) / deg }, atan: { by: (n) => Math.atan(n) / deg },
  sqrt: { by: Math.sqrt, size: true }, round: { by: Math.round, size: true }, min: { by: Math.min, size: true, many: true }, max: { by: Math.max, size: true, many: true },
};
type Token = { k: 'n'; n: number; unit?: string } | { k: 'name'; s: string } | { k: 'op'; s: string };
const words: Record<string, Unit> = { mm: 'mm', cm: 'cm', m: 'm', metre: 'm', metres: 'm', meter: 'm', meters: 'm', in: 'in', inch: 'in', inches: 'in', '"': 'in', ft: 'ft', foot: 'ft', feet: 'ft', "'": 'ft' };
function tokens(text: string): Token[] | null {
  const out: Token[] = [];
  let rest = text.trim();
  while (rest) {
    const number = /^(\d+(?:\.\d+)?|\.\d+)\s*(mm|cm|metres?|meters?|m|inch(?:es)?|in|feet|foot|ft|"|')?(?![\w.])/i.exec(rest) ?? /^(\d+(?:\.\d+)?|\.\d+)()/.exec(rest);
    const name = /^(\{[^{}]{1,60}\}|[a-z_][a-z0-9_]*)/i.exec(rest);
    if (number) { out.push({ k: 'n', n: Number(number[1]), unit: number[2]?.toLowerCase() }); rest = rest.slice(number[0].length); }
    else if (name) { out.push({ k: 'name', s: name[1] }); rest = rest.slice(name[0].length); }
    else if (/^[-+*/(),x×÷]/.test(rest)) { out.push({ k: 'op', s: { '×': '*', '÷': '/', x: '*' }[rest[0]] ?? rest[0] }); rest = rest.slice(1); }
    else return null;
    rest = rest.trimStart();
  }
  // 40 x 3: an x between two numbers multiplies.
  return out.map((one, i) => (one.k === 'name' && one.s === 'x' && out[i - 1]?.k === 'n' && out[i + 1]?.k === 'n' ? { k: 'op', s: '*' } : one));
}
// The answer in millimetres, or null if it is not a sum. unit: what a bare number means. look: what a name stands for.
export function sum(text: string, unit: Unit = 'mm', look: (name: string) => number | null = () => null): number | null {
  const list = tokens(text);
  if (!list?.length || list.length > 80) return null;
  // Only one number of a product carries the unit: 3 * 40 in centimetres is 120cm, not 1200.
  const by = units[unit].mm;
  let at = 0;
  let bad = false;
  type Value = { n: number; size: boolean }; // size: already in millimetres
  const settle = (one: Value) => (one.size ? one.n : one.n * by);
  const atom = (): Value => {
    const one = list[at];
    at += 1;
    if (!one) { bad = true; return { n: 0, size: false }; }
    if (one.k === 'n') {
      if (!one.unit) return { n: one.n, size: false };
      let n = one.n * units[words[one.unit]].mm;
      const next = list[at];
      if (words[one.unit] === 'ft' && next?.k === 'n' && (!next.unit || words[next.unit] === 'in')) { n += next.n * 25.4; at += 1; } // 4ft 2in
      return { n, size: true };
    }
    const work = one.k === 'name' && Object.keys(works).includes(one.s) && isOp('(') ? works[one.s] : null;
    if (work) {
      at += 1;
      const given = [add()];
      while (work.many && isOp(',')) { at += 1; given.push(add()); }
      if (!isOp(')')) bad = true;
      at += 1;
      const size = Boolean(work.size) && given.some((n) => n.size);
      return { n: work.by(...given.map((n) => (size ? settle(n) : n.n))), size };
    }
    if (one.k === 'name') { const n = look(one.s.replace(/^\{|\}$/g, '')); if (n === null) bad = true; return { n: n ?? 0, size: true }; }
    if (one.s === '-') { const next = atom(); return { ...next, n: -next.n }; }
    if (one.s === '+') return atom();
    if (one.s === '(') { const inner = add(); const end = list[at]; if (end?.k !== 'op' || end.s !== ')') bad = true; at += 1; return inner; }
    bad = true;
    return { n: 0, size: false };
  };
  const isOp = (...ops: string[]) => { const one = list[at]; return one?.k === 'op' && ops.includes(one.s) ? one.s : ''; };
  const times = (): Value => { let left = atom(); for (let op = isOp('*', '/'); op; op = isOp('*', '/')) { at += 1; const right = atom(); left = op === '*' ? { n: left.n * right.n, size: left.size || right.size } : { n: left.n / right.n, size: left.size && !right.size }; } return left; };
  const add = (): Value => { let left = times(); for (let op = isOp('+', '-'); op; op = isOp('+', '-')) { at += 1; const right = times(); const both = left.size || right.size; const [a, b] = both ? [settle(left), settle(right)] : [left.n, right.n]; left = { n: op === '+' ? a + b : a - b, size: both }; } return left; };
  const answer = settle(add());
  return bad || at !== list.length || !Number.isFinite(answer) ? null : answer;
}
