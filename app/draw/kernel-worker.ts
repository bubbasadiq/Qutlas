// The heavy sums, done away from the page so it never stops answering the hand.
import { loadKernel } from '../lib/draw/kernel';
import { needsKernel, work, type Asked, type Work } from './work';

self.onmessage = async ({ data: { id, what, asked, from } }: MessageEvent<{ id: number; what: Work; asked: Asked<Work>; from: string }>) => {
  const here = !needsKernel(what) || await loadKernel(from);
  self.postMessage({ id, here, answer: here ? (work[what] as (one: Asked<Work>) => unknown)(asked) : null });
};
