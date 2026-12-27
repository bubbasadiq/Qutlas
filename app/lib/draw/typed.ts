// Commands people type with their sizes: pipe 48 long 1200, fillet 10, copy 5 every 200, paint red.
import { kinds, nearest, profileOf } from './section.ts';
import { colours, finishes, type Finish } from './more.ts';
import { stuff, type Stuff } from './stuff.ts';
import { sum, type Unit } from './sums.ts';

export type Order =
  | { do: 'bar'; section: string; long: number; upright: boolean }
  | { do: 'flat'; shape: 'square' | 'circle' | 'slot'; w: number; h: number; t: number; wood: boolean; cut: boolean }
  | { do: 'corner'; by: number }
  | { do: 'offset' | 'turn' | 'length' | 'width' | 'height' | 'thick' | 'bolt' | 'ring' | 'shell'; by: number }
  | { do: 'bend'; angle: number; r?: number }
  | { do: 'copy'; count: number; every: number; way: 'across' | 'up' }
  | { do: 'around'; count: number; whole: number }
  | { do: 'move'; x: number; y: number; z: number }
  | { do: 'name' | 'note'; text: string }
  | { do: 'look'; f: Finish; c?: string }
  | { do: 'made'; m: Stuff };
export type Typed = { words: string; order: Order };

const bars: [RegExp, string][] = [[/^(round )?pipe/, 'pipe'], [/^(square |box )?(tube|section)/, 'tube'], [/^angle/, 'angle'], [/^flat( ?bar)?/, 'flat'], [/^(rod|round bar)/, 'rod'], [/^square bar/, 'bar'], [/^(u )?channel/, 'channel'], [/^(i |h )?beam/, 'beam'], [/^(timber|wood|batten)/, 'timber']];
const mm = (n: number) => String(Math.round(n * 10) / 10);

export function typed(raw: string, unit: Unit = 'mm'): Typed | null {
  const said = raw.trim().replace(/\s+/g, ' ');
  const text = said.toLowerCase().replace(/(\d)\s*[x×*]\s*(?=\d)/g, '$1x');
  if (!text) return null;
  const size = (one: string | undefined) => (one === undefined ? null : sum(one, unit));
  const number = '(-?[\\d.]+(?: ?(?:mm|cm|m|in|ft|"|\'))?)';
  const named = /^(name|call it|rename)(?: to| it)? (.+)$/i.exec(said);
  if (named) return { words: `Name it ${named[2].slice(0, 60)}`, order: { do: 'name', text: named[2].slice(0, 60) } };
  const noted = /^note (.+)$/i.exec(said);
  if (noted) return { words: `Note: ${noted[1].slice(0, 60)}`, order: { do: 'note', text: noted[1].slice(0, 400) } };

  for (const [test, kind] of bars) {
    const start = test.exec(text);
    if (!start) continue;
    const rest = text.slice(start[0].length).trim();
    const found = new RegExp(`^([\\d.]+(?:x[\\d.]+){0,2})?\\s*(?:mm)?\\s*(?:(?:long|length|,|by)?\\s*${number})?\\s*(?:long)?\\s*(up|upright|vertical|standing)?$`).exec(rest);
    if (!found) continue;
    let [, sizes, long] = found;
    const list = (sizes ?? '').split('x').map(Number).filter((n) => n > 0);
    if (!long && list.length === 1 && list[0] > 250) { long = sizes; list.length = 0; } // pipe 1200
    const exact = `${kind}-${kind === 'tube' && list.length === 1 ? [list[0], list[0]].join('x') : list.join('x')}`;
    const section = !list.length ? kinds[kind].sizes[Math.floor(kinds[kind].sizes.length / 3)] : profileOf(exact) ? exact : kinds[kind].sizes.find((id) => id.startsWith(`${exact}x`) || id === exact) ?? (kind === 'tube' && list.length > 1 ? kinds.tube.sizes.map((id) => ({ id, by: Math.abs(profileOf(id)!.h - list[0]) + Math.abs(profileOf(id)!.w - list[1]) })).sort((a, b) => a.by - b.by)[0].id : nearest(kind, list[0]));
    const run = size(long) ?? 1000;
    if (run < 10 || run > 6000) return null;
    const upright = Boolean(found[3]);
    return { words: `${profileOf(section)!.name}, ${mm(run)}mm long${upright ? ', upright' : ''}`, order: { do: 'bar', section, long: run, upright } };
  }
  const flat = /^(plate|sheet|board|hole|slot|circle|disc|rectangle|square) ([\d.]+)(?:x([\d.]+))?(?:x([\d.]+))?(?: ?(?:mm)?)?$/.exec(text);
  if (flat) {
    const [, kind, a, b, c] = flat;
    const by = sum('1', unit)!;
    const [w, h] = [Number(a) * by, b ? Number(b) * by : Number(a) * by];
    const wood = kind === 'board';
    const cut = kind === 'hole' || kind === 'slot';
    const shape = kind === 'slot' && b ? 'slot' : ['hole', 'circle', 'disc'].includes(kind) && !b ? 'circle' : 'square';
    if (w < 1 || h < 1 || w > 6000 || h > 6000) return null;
    return { words: `${kind[0].toUpperCase()}${kind.slice(1)} ${mm(w)}${b ? ` x ${mm(h)}` : ''}mm${c ? `, ${c}mm thick` : ''}`, order: { do: 'flat', shape, w, h, t: c ? Number(c) : wood ? 18 : 5, wood, cut } };
  }
  const plain: [RegExp, string, Order['do'] | 'round' | 'cut'][] = [[/^(fillet|round|radius)/, 'Round the corners by', 'round'], [/^(chamfer|cut corners?)/, 'Cut the corners by', 'cut'], [/^offset/, 'Offset by', 'offset'], [/^length/, 'Length', 'length'], [/^width/, 'Width', 'width'], [/^height/, 'Height', 'height'], [/^(thickness|thick)/, 'Thickness', 'thick'], [/^(turn|rotate)/, 'Turn by', 'turn'], [/^bolt m?/, 'Bolt, M', 'bolt'], [/^ring/, 'Ring across', 'ring'], [/^(hollow|shell)/, 'Hollow out, walls', 'shell']];
  for (const [test, words, kind] of plain) {
    const start = test.exec(text);
    if (!start) continue;
    const turn = kind === 'turn' || kind === 'bolt';
    const by = turn ? Number(text.slice(start[0].length).replace(/(degrees?|deg|°)$/, '').trim() || NaN) : size(text.slice(start[0].length).trim());
    if (by === null || !Number.isFinite(by) || (by <= 0 && kind !== 'offset' && kind !== 'turn')) continue;
    const label = `${words}${kind === 'bolt' ? '' : ' '}${mm(by)}${kind === 'turn' ? ' degrees' : kind === 'bolt' ? '' : 'mm'}`;
    return { words: label, order: kind === 'round' ? { do: 'corner', by } : kind === 'cut' ? { do: 'corner', by: -by } : ({ do: kind, by } as Order) };
  }
  const bend = new RegExp(`^bend (-?[\\d.]+)(?: ?(?:deg|degrees|°))?(?:,? (?:radius|r) ?${number})?$`).exec(text);
  if (bend && Math.abs(Number(bend[1])) <= 175 && Number(bend[1])) { const r = size(bend[2]) ?? undefined; return { words: `Bend ${mm(Number(bend[1]))} degrees${r ? `, ${mm(r)}mm radius` : ''}`, order: { do: 'bend', angle: Number(bend[1]), r } }; }
  const copy = new RegExp(`^(?:copy|repeat|array) (\\d+)(?: times)?(?:,? every ${number})?(?: (up|across))?$`).exec(text);
  if (copy && Number(copy[1]) > 0 && Number(copy[1]) <= 100) { const every = size(copy[2]) ?? 100; return { words: `${copy[1]} more, one every ${mm(every)}mm${copy[3] === 'up' ? ' going up' : ''}`, order: { do: 'copy', count: Number(copy[1]), every, way: copy[3] === 'up' ? 'up' : 'across' } }; }
  const round = /^(?:around|round a circle|circle of) (\d+)(?:,? (?:over|through) (\d+))?$/.exec(text);
  if (round && Number(round[1]) > 1 && Number(round[1]) <= 100) return { words: `${round[1]} in a circle`, order: { do: 'around', count: Number(round[1]), whole: Number(round[2] ?? 360) } };
  const move = new RegExp(`^move ${number}(?: (left|right|up|down|back|forward|front))?$`).exec(text);
  const by = move ? size(move[1]) : null;
  if (move && by) { const way = move[2] ?? 'right'; const [x, y, z] = ({ left: [-by, 0, 0], right: [by, 0, 0], up: [0, by, 0], down: [0, -by, 0], back: [0, 0, by], forward: [0, 0, -by], front: [0, 0, -by] } as Record<string, number[]>)[way]; return { words: `Move ${mm(by)}mm ${way}`, order: { do: 'move', x, y, z } }; }

  const painted = /^(?:paint|colour|color)(?: it)? (#[0-9a-f]{6}|[a-z]+)$/.exec(text);
  const c = painted && (painted[1][0] === '#' ? painted[1] : colours.find(([name]) => name.toLowerCase() === painted[1])?.[1]);
  if (c) return { words: `Paint it ${painted![1]}`, order: { do: 'look', f: 'painted', c } };
  const done = (Object.keys(finishes) as Finish[]).find((f) => f !== 'raw' && (text === f || text === finishes[f].name.toLowerCase() || text === f.replace(/(ed|d)$/, '') || text === f.replace(/ised$/, 'ise')));
  if (done && done !== 'painted') return { words: finishes[done].name, order: { do: 'look', f: done } };
  const made = /^(?:make it |material |made of |in )(.+)$/.exec(text)?.[1];
  const m = made && (Object.keys(stuff) as Stuff[]).find((id) => stuff[id].name.toLowerCase() === made || id === made);
  if (m) return { words: `Make it ${stuff[m].name.toLowerCase()}`, order: { do: 'made', m } };
  return null;
}
