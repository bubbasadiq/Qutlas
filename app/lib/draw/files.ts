// The files people can take away: a drawing (PDF), a cutting file (DXF) and a cut list (CSV). Made in the browser, nothing is uploaded.
import { flatArt, ink, pictureArt, viewArt, viewSize, type Art, type Point } from './art.ts';
import { plainLoop, stretches } from './arcs.ts';
import { partRects, wholeRect } from './edit.ts';
import { BAR, SHEET, barPlans, sheetPlans } from './nest.ts';
import type { Drawing, Flat, Piece, View } from './models.ts';
import type { Dim } from './more.ts';
import { dimArt, PAGE, wrap } from './paper.ts';
import { nameOfStuff } from './stuff.ts';

const capital = (words: string) => words[0].toUpperCase() + words.slice(1);
const cell = (value: string | number) => (/[",\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value));
export const cutListCsv = (pieces: Piece[]) => [['Part', 'Material', 'Size', 'How many'], ...pieces.map((piece) => [piece.label, capital(nameOfStuff(piece.material)), piece.size, piece.quantity])].map((row) => row.map(cell).join(',')).join('\r\n');

export const flatPieces = (pieces: Piece[]) => pieces.filter((piece): piece is Piece & { flat: Flat; thickness: number } => Boolean(piece.flat));

// Every flat piece once, full size in millimetres, side by side. Layer CUT is the cutter's path. BEND and NOTE are not cut.
export function cuttingFile(pieces: Piece[]) {
  const out: (string | number)[] = [0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC',
    0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, 3, ...[['CUT', 7], ['BEND', 5], ['NOTE', 8]].flatMap(([name, colour]) => [0, 'LAYER', 2, name, 70, 0, 62, colour, 6, 'CONTINUOUS']), 0, 'ENDTAB', 0, 'ENDSEC',
    0, 'SECTION', 2, 'ENTITIES'];
  const n = (value: number) => Number(value.toFixed(3));
  let x = 0;
  for (const piece of flatPieces(pieces)) {
    const { flat } = piece;
    if (flat.loops) for (const loop of flat.loops) {
      out.push(0, 'POLYLINE', 8, 'CUT', 66, 1, 10, 0, 20, 0, 30, 0, 70, 1);
      const plain = plainLoop(loop);
      for (const { from, arc } of stretches(plain)) out.push(0, 'VERTEX', 8, 'CUT', 10, n(x + plain[from][0]), 20, n(plain[from][1]), 30, 0, ...(arc ? [42, Number(Math.tan(arc.sweep / 4).toFixed(6))] : [])); // curves go out as true arcs
      out.push(0, 'SEQEND', 8, 'CUT');
    }
    else if (flat.disc) out.push(0, 'CIRCLE', 8, 'CUT', 10, n(x + flat.width / 2), 20, n(flat.width / 2), 30, 0, 40, n(flat.width / 2));
    else {
      out.push(0, 'POLYLINE', 8, 'CUT', 66, 1, 10, 0, 20, 0, 30, 0, 70, 1);
      const r = flat.corner ?? 0;
      const { width: w, height: h } = flat;
      // Rounded corners go out as true arcs (a bulge of tan 22.5 degrees is a quarter circle).
      const path: [number, number, boolean][] = r ? [[r, 0, false], [w - r, 0, true], [w, r, false], [w, h - r, true], [w - r, h, false], [r, h, true], [0, h - r, false], [0, r, true]] : flat.outline.map(([px, py]) => [px, py, false]);
      for (const [px, py, turn] of path) out.push(0, 'VERTEX', 8, 'CUT', 10, n(x + px), 20, n(py), 30, 0, ...(turn ? [42, 0.414214] : []));
      out.push(0, 'SEQEND', 8, 'CUT');
    }
    for (const hole of flat.holes) out.push(0, 'CIRCLE', 8, 'CUT', 10, n(x + hole.x), 20, n(hole.y), 30, 0, 40, n(hole.d / 2));
    for (const [x1, y1, x2, y2] of flat.slits ?? []) out.push(0, 'LINE', 8, 'CUT', 10, n(x + x1), 20, n(y1), 30, 0, 11, n(x + x2), 21, n(y2), 31, 0); // cut once, down the middle
    for (const [x1, y1, x2, y2] of flat.bends) out.push(0, 'LINE', 8, 'BEND', 10, n(x + x1), 20, n(y1), 30, 0, 11, n(x + x2), 21, n(y2), 31, 0);
    const text = Math.max(5, Math.min(30, flat.width / 16));
    const words = [`${piece.label}, cut ${piece.quantity}`, `${piece.thickness}mm ${nameOfStuff(piece.material)}`];
    words.forEach((line, index) => out.push(0, 'TEXT', 8, 'NOTE', 10, n(x), 20, n(-text * 1.8 * (index + 1)), 30, 0, 40, n(text), 1, line));
    x += Math.max(flat.width, words[0].length * text) + 50;
  }
  out.push(0, 'ENDSEC', 0, 'EOF');
  return `${out.join('\r\n')}\r\n`;
}

export type Sheet = { title: string; about: string; date: string; places?: boolean; block?: Record<string, string>; dims?: Dim[]; more?: Art[][] }; // places: list where each piece goes, for anything changed by hand. block: who it is for and its number. dims: sizes put on by hand. more: pages from elsewhere

// The drawing as A4 pages: the views, the cut list, then each flat part that has holes, bends or corners cut out.
export function drawingPages(drawing: Drawing, sheet: Sheet): Art[][] {
  const { w, h, edge } = PAGE;
  const pages: Art[][] = [];
  const bottom = h - edge - 16;
  const text = (x: number, y: number, s: string, size: number, more: Partial<Extract<Art, { k: 'text' }>> = {}): Art => ({ k: 'text', x, y, s, size, ...more });

  // One scale for all three views, laid out so they line up.
  const size = 3.4;
  const [fw, fh] = viewSize(drawing, 'front');
  const [sw] = viewSize(drawing, 'side');
  const [, th] = viewSize(drawing, 'top');
  const area = { x: edge, y: edge + 4, w: w - edge * 2, h: bottom - edge - 8 };
  const padX = size * 5.6;
  const padY = size * 3 + 4;
  const scale = Math.min((area.w - padX * 2) / (fw + Math.max(sw, fw * 0.75)), (area.h - padY * 2) / (fh + Math.max(th, fh * 0.45)));
  const colA = fw * scale + padX;
  const rowA = fh * scale + padY;
  const front = { x: area.x, y: area.y, w: colA, h: rowA };
  const side = { x: area.x + colA, y: area.y, w: sw * scale + padX, h: rowA };
  const top = { x: area.x, y: area.y + rowA, w: colA, h: th * scale + padY };
  const tags = tagsFor(drawing);
  const on = (view: View) => (place: (p: Point) => Point) => (sheet.dims ?? []).filter((one) => one.view === view).flatMap((one) => dimArt(one, place, size * 0.9));
  const name = (box: { x: number; y: number }, s: string) => text(box.x, box.y - 1, s, 3.2, { bold: true });
  pages.push([
    name(front, 'Front'), ...viewArt(drawing, 'front', front, size, scale, tags.front, on('front')),
    name(side, 'Side'), ...viewArt(drawing, 'side', side, size, scale, tags.side, on('side')),
    name(top, 'From above'), ...viewArt(drawing, 'top', top, size, scale, tags.top, on('top')),
    ...pictureArt(drawing, { x: area.x + colA + 10, y: area.y + rowA + 6, w: area.w - colA - 14, h: area.h - rowA - 8 }, 0.12),
  ]);

  let page: Art[] = [];
  let y = 0;
  const begin = () => {
    page = [text(edge, edge + 6, 'Cut list', 6, { bold: true }), text(edge + 9, edge + 17, 'Part', 3.4, { bold: true }), text(edge + 85, edge + 17, 'Size', 3.4, { bold: true }), text(w - edge, edge + 17, 'How many', 3.4, { bold: true, anchor: 'end' })];
    pages.push(page);
    y = edge + 20;
  };
  begin();
  for (const [index, piece] of drawing.pieces.entries()) {
    const label = wrap(piece.label, 40);
    const about = wrap(piece.material === 'steel' ? `${piece.size}, mild steel` : piece.size, 78);
    const tall = Math.max(label.length, about.length) * 4.8 + 3.6;
    if (y + tall > bottom) begin();
    page.push({ k: 'poly', open: true, pts: [[edge, y], [w - edge, y]], stroke: '#ccd4db', w: 0.2 });
    label.forEach((line, i) => page.push(text(edge + 9, y + 5.6 + i * 4.8, line, 3.6)));
    page.push(text(edge, y + 5.6, String(index + 1), 3.6, { bold: true, fill: ink.dim }));
    about.forEach((line, i) => page.push(text(edge + 85, y + 5.6 + i * 4.8, line, 3.6)));
    page.push(text(w - edge, y + 5.6, String(piece.quantity), 3.6, { anchor: 'end', bold: true }));
    y += tall;
  }
  const notes = [...(drawing.engineer ? [drawing.engineer] : []), ...drawing.checks].flatMap((note) => wrap(note, 120));
  if (y + notes.length * 5 + 6 > bottom) begin();
  notes.forEach((note, i) => page.push(text(edge, y + 8 + i * 5, note, 3.4, { fill: ink.quiet })));

  for (const piece of flatPieces(drawing.pieces)) {
    const { flat } = piece;
    if (!flat.holes.length && !flat.bends.length && !flat.slits && !flat.disc && !flat.corner && !flat.loops && flat.outline.length === 4) continue;
    const side2 = 78;
    const lines = [
      `${piece.thickness}mm ${nameOfStuff(piece.material)}, cut ${piece.quantity}`,
      ...(flat.loops ? ['Cut to shape. Use the DXF file.'] : []),
      ...(flat.bends.length ? ['Shown flat. Dashed lines are bends.', ...flat.bends.map(([x1, y1, x2], i) => `${flat.angles ? `${i + 1}. ` : ''}Bend ${x1 === x2 ? `${one(x1)} from the left` : `${one(y1)} from the bottom`}${flat.angles ? `, ${one(Math.abs(flat.angles[i]))} degrees ${flat.angles[i] > 0 ? 'up' : 'down'}` : ''}`), `${flat.angles ? 'I' : 'Each bend 90 degrees, i'}nside radius = thickness.`, 'Test one piece: bends vary by machine.'] : []),
      ...(flat.holes.length ? [`${flat.holes.length} ${flat.holes.length === 1 ? 'hole' : 'holes'}. From the left, then the bottom:`, ...flat.holes.slice(0, 22).map((hole) => `${one(hole.x)}, ${one(hole.y)}, ${one(hole.d)}mm across${hole.fit ? `. ${hole.fit}` : hole.kind ? `, ${hole.kind}` : ''}`), ...(flat.holes.length > 22 ? ['The rest are in the cutting file.'] : [])] : []),
    ];
    pages.push([
      text(edge, edge + 6, piece.label.split(', ')[0], 6, { bold: true }),
      ...flatArt(flat, { x: edge, y: edge + 12, w: w - edge * 2 - side2, h: bottom - edge - 16 }, size),
      ...lines.map((line, i) => text(w - edge - side2 + 8, edge + 20 + i * 5.6, line, 3.4)),
    ]);
  }

  if (sheet.places) pages.push(...placePages(drawing, bottom));
  pages.push(...planPages(drawing.pieces, bottom), ...(sheet.more ?? []));
  const { client, number, revision, by } = sheet.block ?? {};
  const block = [client && `For ${client}`, number && `No. ${number}`, revision && `Revision ${revision}`, by && `Drawn by ${by}`].filter(Boolean).join(', ');

  pages.forEach((art, index) => {
    const line = h - edge - 9;
    art.push({ k: 'poly', open: true, pts: [[edge, line], [w - edge, line]], stroke: ink.dim, w: 0.4 },
      text(edge, h - edge - 2, 'Qutlas', 5, { bold: true, fill: ink.dim }), text(edge + 24, h - edge - 2, sheet.title, 3.6, { bold: true }), text(edge + 24, h - edge + 2.6, [block, sheet.about].filter(Boolean).join('. ').slice(0, 130), 3),
      text(w - edge, h - edge - 2, `Sheet ${index + 1} of ${pages.length}, ${sheet.date}`, 3, { anchor: 'end' }), text(w - edge, h - edge + 2.6, 'All sizes in millimetres. Check before cutting.', 3, { anchor: 'end' }));
  });
  return pages;
}

// The number each piece has on the cut list, put on one of them in the view that shows it best.
const rowOf = (drawing: Drawing) => { const rows = new Map(drawing.pieces.map((piece, i) => [piece.key, i + 1])); return new Map(drawing.solids.flatMap((solid) => { const n = rows.get(solid.piece ?? ''); return solid.part && n ? [[solid.part, n] as const] : []; })); };
const numbered = (drawing: Drawing) => drawing.parts.filter((part) => part.item);
function tagsFor(drawing: Drawing): Record<View, { x: number; y: number; n: number }[] | undefined> {
  const out: Record<View, { x: number; y: number; n: number }[]> = { front: [], side: [], top: [] };
  if (drawing.pieces.length < 2) return { front: undefined, side: undefined, top: undefined };
  const row = rowOf(drawing);
  const views = Object.keys(out) as View[];
  const rects = views.map((view) => partRects(drawing, view));
  const best = new Map<number, { view: View; x: number; y: number; area: number }>();
  for (const [id, n] of row) views.forEach((view, i) => { const rect = rects[i].get(id); if (!rect) return; const area = rect.w * rect.h * (view === 'front' ? 1.5 : 1); if (area > (best.get(n)?.area ?? 0) * 1.01) best.set(n, { view, x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, area }); });
  for (const [n, { view, x, y }] of best) out[view].push({ x, y, n });
  return out;
}

// Every piece with its distance from the left and the floor, to its own edges.
function placePages(drawing: Drawing, bottom: number): Art[][] {
  const { w, edge } = PAGE;
  const pages: Art[][] = [];
  const columns = [edge, edge + 14, edge + 74, edge + 176, edge + 206, edge + 236] as const;
  let page: Art[] = [];
  let y = Infinity;
  const line = (values: string[], bold = false) => values.forEach((s, i) => page.push({ k: 'text', x: columns[i], y: y + 4.4, s, size: 3.2, bold }));
  const whole = { front: wholeRect(drawing, 'front'), top: wholeRect(drawing, 'top') };
  const rects = { front: partRects(drawing, 'front'), top: partRects(drawing, 'top') };
  const list = numbered(drawing);
  const row = rowOf(drawing);
  const rows = [...list.map((part) => [String(row.get(part.id) ?? ''), part] as const), ...drawing.parts.filter((part) => !part.item && !/\/(back|side|shelf)$/.test(part.id)).map((part) => [String(row.get(part.id) ?? ''), part] as const)];
  for (const [n, part] of rows) {
    if (y + 6 > bottom) { page = [{ k: 'text', x: edge, y: edge + 6, s: 'Where each piece goes', size: 6, bold: true }]; pages.push(page); y = edge + 12; line(['', 'Piece', 'Size', 'From left', 'From floor', 'From front'], true); y += 6; }
    const front = rects.front.get(part.id);
    const top = rects.top.get(part.id);
    if (!front || !top) continue;
    const key = drawing.solids.find((solid) => solid.part === part.id)?.piece;
    page.push({ k: 'poly', open: true, pts: [[edge, y], [w - edge, y]], stroke: '#ccd4db', w: 0.15 });
    line([n, part.label.slice(0, 32), wrap(drawing.pieces.find((piece) => piece.key === key)?.size ?? '', 58)[0], one(front.x - whole.front.x), one(front.y - whole.front.y), one(top.y - whole.top.y)]);
    y += 6;
  }
  if (drawing.parts.some((part) => part.id.endsWith('/back')) && page.length) page.push({ k: 'text', x: edge, y: y + 5, s: 'The back is the same as the front, joined by the side rails.', size: 3.2, fill: ink.quiet });
  return pages;
}

// How to cut it all from full bars and sheets.
function planPages(pieces: Piece[], bottom: number): Art[][] {
  const { w, edge } = PAGE;
  const pages: Art[][] = [];
  let page: Art[] = [];
  let y = Infinity;
  const room = (tall: number) => {
    if (y + tall <= bottom) return;
    page = [{ k: 'text', x: edge, y: edge + 6, s: 'Cutting plan', size: 6, bold: true }];
    pages.push(page);
    y = edge + 16;
  };
  const words = (x: number, at: number, s: string, size = 3.4, bold = false, anchor: 'start' | 'middle' = 'start') => page.push({ k: 'text', x, y: at, s, size, bold, anchor });
  const box = (x: number, at: number, wide: number, tall: number, fill?: string) => page.push({ k: 'poly', pts: [[x, at], [x + wide, at], [x + wide, at + tall], [x, at + tall]], fill, stroke: ink.line, w: 0.2 });
  for (const { name, bars } of barPlans(pieces)) {
    const same = new Map<string, { cuts: number[]; left: number; count: number }>();
    for (const bar of bars) { const key = bar.cuts.join(); const found = same.get(key); if (found) found.count += 1; else same.set(key, { ...bar, count: 1 }); }
    room(24);
    words(edge, y + 4, `${name}, ${bars.length} ${bars.length === 1 ? 'bar' : 'bars'} of 6m`, 3.6, true);
    y += 8;
    for (const bar of same.values()) {
      room(13);
      const wide = w - edge * 2 - 34;
      let x = edge + 14;
      words(edge, y + 5.2, `${bar.count} of`);
      box(x, y, wide, 8, '#ffffff');
      for (const cut of bar.cuts) { const long = (cut / BAR) * wide; box(x, y, long, 8, '#dfe5ea'); if (long > 9) words(x + long / 2, y + 5.2, String(cut), 3, false, 'middle'); x += long + (3 / BAR) * wide; }
      words(w - edge - 18, y + 5.2, `left ${Math.round(bar.left)}`, 3);
      y += 11;
    }
    y += 5;
  }
  for (const { name, sheets } of sheetPlans(pieces)) {
    const same = new Map<string, { parts: (typeof sheets)[number]; count: number }>();
    for (const parts of sheets) { const key = JSON.stringify(parts); const found = same.get(key); if (found) found.count += 1; else same.set(key, { parts, count: 1 }); }
    const wide = 126;
    const scale = wide / SHEET.w;
    const tall = SHEET.h * scale;
    room(tall + 18);
    words(edge, y + 4, `${name}, ${sheets.length} ${sheets.length === 1 ? 'sheet' : 'sheets'} of ${SHEET.w} x ${SHEET.h}mm`, 3.6, true);
    y += 8;
    let column = 0;
    for (const { parts, count } of same.values()) {
      if (column === 0) room(tall + 10);
      const x = edge + column * (wide + 12);
      box(x, y, wide, tall, '#ffffff');
      for (const part of parts) {
        box(x + part.x * scale, y + part.y * scale, part.w * scale, part.h * scale, '#dfe5ea');
        if (part.w * scale > 20 && part.h * scale > 5) words(x + (part.x + part.w / 2) * scale, y + (part.y + part.h / 2) * scale + 1, `${Math.round(part.w)} x ${Math.round(part.h)}`, 2.8, false, 'middle');
      }
      if (count > 1) words(x, y + tall + 4, `${count} of these`, 3);
      column = 1 - column;
      if (column === 0) y += tall + 9;
    }
    if (column) y += tall + 9;
    y += 4;
  }
  return pages;
}

const one = (value: number) => String(Math.round(value * 10) / 10);

// Letter widths of Helvetica, in thousandths of the type size, for the characters used here.
const narrow: Record<string, number> = { ' ': 278, ',': 278, '.': 278, ':': 278, "'": 191, '/': 278, '-': 333, '(': 333, ')': 333, i: 222, j: 222, l: 222, t: 278, f: 278, r: 333, I: 278, m: 833, w: 722, M: 833, W: 944, s: 500, c: 500, k: 500, v: 500, x: 500, y: 500, z: 500 };
const lengthOf = (text: string, size: number) => ([...text].reduce((sum, letter) => sum + (narrow[letter] ?? (/[A-Z]/.test(letter) ? 690 : 556)), 0) * size) / 1000;

export function pdf(pages: Art[][]): Uint8Array {
  const mm = 72 / 25.4;
  const f = (value: number) => Number(value.toFixed(3));
  const colour = (hex: string) => [1, 3, 5].map((i) => f(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');
  const flip = ([x, y]: Point) => `${f(x * mm)} ${f((PAGE.h - y) * mm)}`;
  const paint = (fill?: string, stroke?: string, open?: boolean) => (fill && stroke ? (open ? 'B' : 'b') : fill ? 'f' : open ? 'S' : 's');
  const draw = (item: Art) => {
    if (item.k === 'text') {
      const plain = item.s.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/[\\()]/g, '\\$&');
      const shift = (item.anchor === 'middle' ? 0.5 : item.anchor === 'end' ? 1 : 0) * lengthOf(item.s, item.size) * (item.bold ? 1.06 : 1);
      const at = item.turn ? `0 1 -1 0 ${flip([item.x, item.y + shift])}` : `1 0 0 1 ${flip([item.x - shift, item.y])}`;
      return `BT ${colour(item.fill ?? ink.line)} rg /${item.bold ? 'B' : 'R'} ${f(item.size * mm)} Tf ${at} Tm (${plain}) Tj ET`;
    }
    const set = `${item.fill ? `${colour(item.fill)} rg ` : ''}${item.stroke ? `${colour(item.stroke)} RG ${f((item.w ?? 0.2) * mm)} w ` : ''}`;
    if (item.k === 'circle') {
      const { x, y, r } = item;
      const c = r * 0.5523;
      const curve = (a: Point, b: Point, d: Point) => `${flip(a)} ${flip(b)} ${flip(d)} c`;
      return `${set}[] 0 d ${flip([x + r, y])} m ${curve([x + r, y + c], [x + c, y + r], [x, y + r])} ${curve([x - c, y + r], [x - r, y + c], [x - r, y])} ${curve([x - r, y - c], [x - c, y - r], [x, y - r])} ${curve([x + c, y - r], [x + r, y - c], [x + r, y])} ${paint(item.fill, item.stroke)}`;
    }
    if (item.k === 'path') return `${set}[] 0 d ${item.loops.map((loop) => `${loop.map((point, i) => `${flip(point)} ${i ? 'l' : 'm'}`).join(' ')} h`).join(' ')} ${item.fill && item.stroke ? 'B*' : item.fill ? 'f*' : 'S'}`;
    return `${set}[${item.dash ? '5 3' : ''}] 0 d ${item.pts.map((point, i) => `${flip(point)} ${i ? 'l' : 'm'}`).join(' ')} ${paint(item.fill, item.stroke, item.open)}`;
  };
  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  pages.forEach((art, i) => {
    const content = `1 j 1 J\n${art.map(draw).join('\n')}`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(PAGE.w * mm)} ${f(PAGE.h * mm)}] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`);
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  });
  let file = '%PDF-1.4\n';
  const starts = objects.map((body, i) => { const at = file.length; file += `${i + 1} 0 obj\n${body}\nendobj\n`; return at; });
  const table = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF`;
  return new TextEncoder().encode(file);
}
