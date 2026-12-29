// Each side of a block that has something worked into it, drawn square on with where to cut.
import { ink, type Art, type Box, type Point } from './art.ts';
import { bitsOf, edgeWords, nameOfBit, outlineOfBit, sideList, sideNames, sideSize, type Bit, type Side6 } from './block.ts';
import type { FormItem } from './job.ts';
import { outlineOf } from './job.ts';
import { areaOf } from './shapes.ts';
import { dimArt, PAGE, wrap } from './paper.ts';

const mm = (n: number) => String(Math.round(n * 10) / 10);
// Measured from the same corner as the front, so these are looked at through the block.
const through: Partial<Record<Side6, string>> = { back: ', seen through from the front', left: ', seen through from the right', bottom: ', seen through from above' };
export const workedSides = (item: FormItem): { on: Side6; name: string; bits: Bit[] }[] => sideList.map((on) => ({ on, name: `${sideNames[on]}${through[on] ?? ''}`, bits: bitsOf(item).filter((bit) => bit.on === on) })).filter((one) => one.bits.length);

export function sideArt(item: FormItem, on: Side6, box: Box, size: number): Art[] {
  const { p } = item;
  const { w, h } = sideSize(p, on);
  const bits = bitsOf(item).filter((bit) => bit.on === on);
  const room = size * 4;
  const scale = Math.min((box.w - room * 2) / w, (box.h - room * 2) / h);
  const [x0, y0] = [box.x + (box.w - w * scale) / 2, box.y + (box.h - h * scale) / 2];
  const place = ([x, y]: Point): Point => [x0 + x * scale, y0 + (h - y) * scale];
  const flat = on === 'top' || on === 'bottom';
  const edge: Point[] = flat && p.round ? outlineOfBit({ shape: 'round', w, h }).map(([x, y]) => [x + w / 2, y + h / 2]) : outlineOf(w, h, { corner: flat ? Math.min(p.r, w / 2 - 0.01, h / 2 - 0.01) || 0 : 0 });
  const art: Art[] = [{ k: 'poly', pts: edge.map(place), fill: '#edf1f4', stroke: ink.line, w: size * 0.08 }];
  const spots = bits.map((bit): Point => [w / 2 + bit.x, h / 2 + bit.y]);
  for (const [i, bit] of [...bits.entries()].sort(([, a], [, b]) => (a.kind === 'boss' ? 0 : 1) - (b.kind === 'boss' ? 0 : 1) || Math.abs(areaOf(outlineOfBit(b))) - Math.abs(areaOf(outlineOfBit(a))))) {
    const [x, y] = spots[i];
    art.push({ k: 'poly', pts: outlineOfBit(bit).map(([a, b]) => place([a + x, b + y])), fill: bit.kind === 'boss' ? '#dde4ea' : '#ffffff', stroke: ink.line, w: size * 0.06 });
    const [cx, cy] = place([x, y]);
    const reach = [Math.max(size * 0.7, (bit.w / 2) * scale + size * 0.4), Math.max(size * 0.7, ((bit.shape === 'round' ? bit.w : bit.h) / 2) * scale + size * 0.4)];
    if (!bit.turn) art.push({ k: 'poly', open: true, pts: [[cx - reach[0], cy], [cx + reach[0], cy]], stroke: ink.dim, w: size * 0.03 }, { k: 'poly', open: true, pts: [[cx, cy - reach[1]], [cx, cy + reach[1]]], stroke: ink.dim, w: size * 0.03 });
    const off = Math.min(reach[0], reach[1]) * 0.7 + size * 0.75;
    art.push({ k: 'circle', x: cx + off, y: cy - off, r: size * 0.68, fill: ink.dim }, { k: 'text', x: cx + off, y: cy - off + size * 0.28, s: String(i + 1), size: size * 0.8, anchor: 'middle', bold: true, fill: '#ffffff' });
  }
  const far = (n: number) => (size * n) / scale;
  // The whole of it above and to the left. Where the middles are, below and to the right, with none closer than there is room to write.
  art.push(...dimArt({ view: 'front', a: [0, h], b: [w, h], off: far(1.4) }, place, size, mm), ...dimArt({ view: 'front', a: [0, 0], b: [0, h], off: far(1.4) }, place, size, mm));
  const steps = (list: number[]) => [...new Set(list.map((n) => Math.round(n * 10) / 10))].sort((a, b) => a - b).filter((n) => n > 0.5);
  const run = (list: number[], least: number) => { let last = 0; return steps(list).filter((n) => { if ((n - last) * scale < size * least) return false; last = n; return true; }); };
  let from = 0;
  for (const x of run(spots.map((s) => s[0]), 1.6)) { art.push(...dimArt({ view: 'front', a: [x, 0], b: [from, 0], off: far(1.8) }, place, size * 0.9, mm)); from = x; }
  from = 0;
  for (const y of run(spots.map((s) => s[1]), 1.6)) { art.push(...dimArt({ view: 'front', a: [w, y], b: [w, from], off: far(1.8) }, place, size * 0.9, mm)); from = y; }
  return art;
}

export function sideRows(item: FormItem, on: Side6): string[] {
  const { w, h } = sideSize(item.p, on);
  return bitsOf(item).filter((bit) => bit.on === on).map((bit) => {
    const size = bit.shape === 'round' ? `${mm(bit.w)}mm` : `${mm(bit.w)} x ${mm(bit.h)}mm`;
    return `${nameOfBit(bit)} ${size}${bit.fit ? `, ${bit.fit}` : ''}, ${bit.kind === 'boss' ? `${mm(bit.d)}mm high` : bit.d ? `${mm(bit.d)}mm deep` : 'right through'}${bit.r && bit.shape === 'square' ? `, corners ${mm(bit.r)}mm` : ''}${bit.turn ? `, turned ${mm(bit.turn)} degrees` : ''}. ${mm(w / 2 + bit.x)} from ${edgeWords[on][0].replace(/ as seen.*/, '')}, ${mm(h / 2 + bit.y)} from ${edgeWords[on][1]}.`;
  });
}

export function workedPages(items: { item: FormItem; name: string }[]): Art[][] {
  const { w, h, edge } = PAGE;
  const side = 84;
  return items.flatMap(({ item, name }) => workedSides(item).flatMap(({ on, name: where }) => {
    const rows = sideRows(item, on).map((row, i) => wrap(`${i + 1}. ${row}`, 46));
    const pages: Art[][] = [];
    const begin = (more = false) => pages.push([
      { k: 'text', x: edge, y: edge + 6, s: `${name}. ${where}${more ? ', more of it' : ''}`, size: 6, bold: true },
      ...sideArt(item, on, { x: edge, y: edge + 12, w: w - edge * 2 - side, h: h - edge * 2 - 34 }, 3.6)]);
    begin();
    let y = edge + 20;
    for (const row of rows) {
      if (y + row.length * 4.8 > h - edge - 18) { begin(true); y = edge + 20; }
      for (const line of row) { pages.at(-1)!.push({ k: 'text', x: w - edge - side + 6, y, s: line, size: 3.4 }); y += 4.8; }
      y += 2.2;
    }
    return pages;
  }));
}
