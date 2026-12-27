// How the pieces come out of full bars and full sheets, with the least left over.
import { sheetGauges } from '../steel.ts';
import { profileOf } from './section.ts';
import type { Piece } from './models.ts';
import { isMetal, nameOfStuff } from './stuff.ts';

export const BAR = 6000;
export const SHEET = { w: 2440, h: 1220 };
const SAW = 3;
const SPACE = 8; // between parts on a sheet

export type BarPlan = { name: string; bars: { cuts: number[]; left: number }[] };
export type SheetPlan = { name: string; sheets: { x: number; y: number; w: number; h: number }[][] };

export function barPlans(pieces: Piece[]): BarPlan[] {
  const groups = new Map<string, number[]>();
  for (const { line, bar, quantity } of pieces) { const from = line?.type === 'length' ? line : bar; if (from) groups.set(from.sectionId, [...(groups.get(from.sectionId) ?? []), ...Array<number>(quantity).fill(from.length)]); }
  return [...groups].map(([id, lengths]) => {
    const bars: { cuts: number[]; left: number }[] = [];
    for (const length of lengths.sort((a, b) => b - a)) {
      let bar = bars.find((item) => item.left >= length);
      if (!bar) { bar = { cuts: [], left: BAR }; bars.push(bar); }
      bar.cuts.push(length);
      bar.left = Math.max(0, bar.left - length - SAW);
    }
    return { name: profileOf(id)!.name, bars };
  });
}

// Parts laid in rows, tallest first, each turned whichever way fits best. Simple to cut, close to the least waste.
export function sheetPlans(pieces: Piece[]): SheetPlan[] {
  const groups = new Map<string, { w: number; h: number }[]>();
  for (const { flat, material, thickness, quantity } of pieces) if (flat && thickness && (material !== 'steel' || sheetGauges.some((gauge) => gauge.thickness === thickness)) && (isMetal(material) || material === 'wood' || material === 'plywood')) { // timber and stone do not come in one sheet size
    const name = material === 'steel' ? sheetGauges.find((gauge) => gauge.thickness === thickness)!.label : `${thickness}mm ${nameOfStuff(material)}`;
    groups.set(name, [...(groups.get(name) ?? []), ...Array<{ w: number; h: number }>(quantity).fill({ w: Math.max(flat.width, flat.height), h: Math.min(flat.width, flat.height) })]);
  }
  return [...groups].map(([name, parts]) => {
    type Row = { y: number; h: number; x: number };
    const sheets: { rows: Row[]; parts: { x: number; y: number; w: number; h: number }[] }[] = [];
    const put = (sheet: (typeof sheets)[number], part: { w: number; h: number }) => {
      for (const [w, h] of [[part.w, part.h], [part.h, part.w]]) {
        const row = sheet.rows.find((item) => h <= item.h && item.x + w <= SHEET.w);
        if (row) { sheet.parts.push({ x: row.x, y: row.y, w, h }); row.x += w + SPACE; return true; }
      }
      const y = sheet.rows.reduce((top, row) => Math.max(top, row.y + row.h + SPACE), 0);
      if (y + part.h > SHEET.h || part.w > SHEET.w) return false;
      sheet.rows.push({ y, h: part.h, x: part.w + SPACE });
      sheet.parts.push({ x: 0, y, w: part.w, h: part.h });
      return true;
    };
    for (const part of parts.sort((a, b) => b.h - a.h || b.w - a.w)) if (!sheets.some((sheet) => put(sheet, part))) { const sheet = { rows: [], parts: [] }; sheets.push(sheet); put(sheet, part); }
    return { name, sheets: sheets.map((sheet) => sheet.parts) };
  });
}
