// Asks the kernel in the background. Where that cannot run, the same sums are done on the page.
import { fitOf, joined, loadKernel, type Fit, type Mesh } from '../lib/draw/kernel';
import type { Drawing } from '../lib/draw/models';
import { widestOpening } from '../lib/draw/openings';

const onPage = { fit: fitOf, joined, widest: widestOpening };
type Answers = { fit: Fit | null; joined: Mesh | null; widest: ReturnType<typeof widestOpening> };
let worker: Worker | null = null;
let broken = false;
let count = 0;
const file = () => new URL(new URL('manifold-3d/manifold.wasm', import.meta.url).href, window.location.href).href;
const waiting = new Map<number, { done: (answer: unknown) => void; failed: () => void }>();

function open(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./kernel-worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<{ id: number; here: boolean; answer: unknown }>) => { const one = waiting.get(data.id); waiting.delete(data.id); if (data.here) one?.done(data.answer); else one?.failed(); };
  worker.onerror = () => { broken = true; worker?.terminate(); worker = null; for (const one of waiting.values()) one.failed(); waiting.clear(); };
  return worker;
}

export async function askKernel<W extends keyof Answers>(what: W, drawing: Drawing): Promise<Answers[W]> {
  if (!broken) try {
    return await new Promise<Answers[W]>((done, failed) => { const id = count += 1; const background = open(); waiting.set(id, { done: done as (answer: unknown) => void, failed }); background.postMessage({ id, what, drawing, from: file() }); });
  } catch { /* on the page instead */ }
  return what === 'widest' || (await loadKernel()) ? (onPage[what](drawing) as Answers[W]) : null;
}
