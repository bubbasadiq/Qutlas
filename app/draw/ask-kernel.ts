// Asks the kernel in the background. Where that cannot run, the same sums are done on the page.
import { loadKernel } from '../lib/draw/kernel';
import { heldFor } from '../lib/draw/brought';
import type { Edits } from '../lib/draw/models';
import { needsKernel, work, type Answer, type Asked, type Work } from './work';

let worker: Worker | null = null;
let broken = false;
let count = 0;
const waiting = new Map<number, { done: (answer: unknown) => void; failed: () => void }>();
const file = () => new URL(new URL('manifold-3d/manifold.wasm', import.meta.url).href, window.location.href).href;

function open(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./kernel-worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<{ id: number; here: boolean; answer: unknown }>) => { const one = waiting.get(data.id); waiting.delete(data.id); if (data.here) one?.done(data.answer); else one?.failed(); };
  worker.onerror = () => { broken = true; worker?.terminate(); worker = null; for (const one of waiting.values()) one.failed(); waiting.clear(); };
  return worker;
}

export async function askKernel<W extends Work>(what: W, asked: Asked<W>): Promise<Answer<W> | null> {
  if (!broken) try {
    return await new Promise<Answer<W>>((done, failed) => { const id = count += 1; const background = open(); waiting.set(id, { done: done as (answer: unknown) => void, failed }); background.postMessage({ id, what, asked, from: file(), held: heldFor((asked as { edits?: Edits })?.edits) }); });
  } catch { /* on the page instead */ }
  return !needsKernel(what) || (await loadKernel()) ? (work[what] as (one: Asked<W>) => Answer<W>)(asked) : null;
}
