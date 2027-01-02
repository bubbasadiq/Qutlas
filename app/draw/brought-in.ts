// Parts from other programs: read here on the person's own device, kept there, and never uploaded until they ask for a price.
import { broughtOf, filesIn, hold, nameOfSkin, type Brought } from '../lib/draw/brought';
import { putDown, type NewItem } from '../lib/draw/edit';
import type { Edits } from '../lib/draw/models';
import { putAll } from '../lib/draw/more';
import { askKernel } from './ask-kernel';
import { toStl } from './exports';

type Read = { success: boolean; meshes: { name?: string; attributes: { position: { array: number[] } }; index: { array: number[] } }[] };
// Each solid in a STEP file as a plain mesh. The reader is large, so it is only fetched for this.
const readStep = (bytes: ArrayBuffer) => new Promise<{ name: string; stl: ArrayBuffer }[]>((done, failed) => {
  const reader = new Worker('/occt/occt-import-js-worker.js');
  const end = window.setTimeout(() => { reader.terminate(); failed(); }, 90000);
  reader.onerror = () => { window.clearTimeout(end); reader.terminate(); failed(); };
  reader.onmessage = ({ data }: MessageEvent<Read>) => {
    window.clearTimeout(end);
    reader.terminate();
    if (!data.success || !data.meshes.length) { failed(); return; }
    done(data.meshes.map(({ name, attributes, index }) => ({ name: name ?? '', stl: toStl({ points: Float64Array.from(attributes.position.array), triangles: Uint32Array.from(index.array) }).buffer as ArrayBuffer })));
  };
  reader.postMessage({ format: 'step', buffer: new Uint8Array(bytes), params: { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.0005, angularDeflection: 0.2 } });
});

// What is kept on this device: each shape under its own name, and the file it came from, for the team to make it from.
const open = () => new Promise<IDBDatabase>((done, failed) => {
  const ask = indexedDB.open('qutlas-parts', 1);
  ask.onupgradeneeded = () => { ask.result.createObjectStore('shapes'); ask.result.createObjectStore('files'); };
  ask.onsuccess = () => done(ask.result);
  ask.onerror = () => failed(ask.error);
});
type Shape = { part: Brought; from: string };
const put = async (shapes: Record<string, Shape>, files: Record<string, File>) => { try {
  const db = await open();
  await new Promise<void>((done, failed) => { const job = db.transaction(['shapes', 'files'], 'readwrite'); for (const [id, one] of Object.entries(shapes)) job.objectStore('shapes').put(one, id); for (const [id, one] of Object.entries(files)) job.objectStore('files').put(one, id); job.oncomplete = () => done(); job.onerror = () => failed(job.error); job.onabort = () => failed(job.error); });
  db.close();
} catch { /* no room, or not allowed: they last until the page is closed, and in a saved file */ } };
const get = async <T>(store: 'shapes' | 'files', ids: string[]): Promise<Record<string, T>> => { try {
  if (!ids.length) return {};
  const db = await open();
  const all = await Promise.all(ids.map((id) => new Promise<[string, T] | null>((done) => { const ask = db.transaction(store).objectStore(store).get(id); ask.onsuccess = () => done(ask.result ? [id, ask.result as T] : null); ask.onerror = () => done(null); })));
  db.close();
  return Object.fromEntries(all.flatMap((one) => (one ? [one] : [])));
} catch { return {}; } };

const origins = new Map<string, File>(); // by the shape's name, for this visit
export const isPart = (name: string) => /\.(stl|step|stp)$/i.test(name);
export const keepParts = (parts: Record<string, Brought>) => { hold(parts); void put(Object.fromEntries(Object.entries(parts).map(([id, part]) => [id, { part, from: '' }])), {}); };
// Fetches what a drawing names and this page does not hold yet.
export async function fetchParts(edits: Edits | undefined) {
  const found = await get<Shape>('shapes', filesIn(edits).filter((id) => !broughtOf(id)));
  hold(Object.fromEntries(Object.entries(found).map(([id, one]) => [id, one.part])));
}
// The files these parts came from, as they were given to us.
export async function filesFor(edits: Edits | undefined): Promise<File[]> {
  const ids = filesIn(edits);
  const here = ids.flatMap((id) => origins.get(id) ?? []);
  const kept = await get<Shape>('shapes', ids.filter((id) => !origins.has(id)));
  const files = await get<File>('files', [...new Set(Object.values(kept).flatMap((one) => (one.from ? [one.from] : [])))]);
  return [...new Set([...here, ...Object.values(files)])];
}

export type Came = { things: NewItem[]; names: string[]; gaps: number; why?: string };
const most = 200;
// Every solid in the file as a piece of its own, standing together as they did.
export async function partsIn(file: File): Promise<Came> {
  const none = (why: string): Came => ({ things: [], names: [], gaps: 0, why });
  if (file.size > 6e7) return none('That file is over 60 MB. Save a smaller one from your program.');
  const title = file.name.replace(/\.\w+$/, '').slice(0, 60);
  let bodies: { name: string; stl: ArrayBuffer }[];
  try { const bytes = await file.arrayBuffer(); bodies = /\.stl$/i.test(file.name) ? [{ name: '', stl: bytes }] : await readStep(bytes); } catch { return none('We could not open that file. Save it again as STEP from your program.'); }
  if (bodies.length > most) return none(`That file has ${bodies.length} parts. We can open up to ${most} at once.`);
  const got: (NonNullable<Awaited<ReturnType<typeof askKernel<'bring'>>>> & { name: string })[] = [];
  for (const body of bodies) { const one = await askKernel('bring', body.stl); if (one) got.push({ ...one, name: body.name }); }
  if (!got.length) return none('We could not make a solid out of that file.');
  const reach = (i: number) => [Math.min(...got.map((one) => one.at[i] - one.part.span[i] / 2)), Math.max(...got.map((one) => one.at[i] + one.part.span[i] / 2))];
  const [[left, right], [floor, top], [near, far]] = [0, 1, 2].map(reach);
  if (Math.max(right - left, top - floor, far - near) > 20000) return none('That is bigger than we can make. Check that it was saved in millimetres.');
  const from = `${Date.now().toString(36)}${Math.round(file.size).toString(36)}`;
  const shapes: Record<string, Shape> = {};
  const things = got.map(({ part, at }): NewItem => {
    const id = nameOfSkin(part);
    shapes[id] = { part, from };
    origins.set(id, file);
    const [w, h, deep] = part.span.map((n) => Math.max(0.1, Math.round(n * 1000) / 1000));
    return { type: 'form', form: 'file', file: id, view: 'front', x: at[0] - (left + right) / 2, y: at[1] - floor, z: at[2] - near, w: Math.max(1, w), h: Math.max(1, h), t: Math.max(0.5, deep), p: { w, h, deep, flip: 0 } };
  });
  hold(Object.fromEntries(Object.entries(shapes).map(([id, one]) => [id, one.part])));
  void put(shapes, { [from]: file });
  const plain = (name: string) => name.replace(/[^\p{L}\p{N} .,()+/-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return { things, names: got.map((one, i) => plain(one.name) || (got.length > 1 ? `${plain(title)} ${i + 1}`.slice(0, 60) : plain(title)) || 'Part'), gaps: got.reduce((sum, one) => sum + one.gaps, 0) };
}
// Put into a drawing, each under its own name. past: how far along to stand them, clear of what is there.
export function putParts(edits: Edits, came: Came, past = 0): { edits: Edits; ids: string[] } {
  const left = Math.min(...came.things.map((one) => one.x - (one as { w: number }).w / 2));
  const made = putDown(edits, past ? came.things.map((one) => ({ ...one, x: one.x - left + past })) : came.things);
  return { edits: putAll(made.edits, 'names', made.ids.map((id, i) => [id, came.names[i]])), ids: made.ids };
}
