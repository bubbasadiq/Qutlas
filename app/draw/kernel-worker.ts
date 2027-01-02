// The heavy sums, done away from the page so it never stops answering the hand.
import { loadKernel } from '../lib/draw/kernel';
import { hold, type Brought } from '../lib/draw/brought';
import { needsKernel, work, type Asked, type Work } from './work';

self.onmessage = async ({ data: { id, what, asked, from, held } }: MessageEvent<{ id: number; what: Work; asked: Asked<Work>; from: string; held?: Record<string, Brought> }>) => {
  if (held) hold(held); // it draws some things again itself
  const here = !needsKernel(what) || await loadKernel(from);
  self.postMessage({ id, here, answer: here ? (work[what] as (one: Asked<Work>) => unknown)(asked) : null });
};
