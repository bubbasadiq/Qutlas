// The heavy sums, done away from the page so it never stops answering the hand.
import { fitOf, joined, loadKernel } from '../lib/draw/kernel';
import type { Drawing } from '../lib/draw/models';
import { widestOpening } from '../lib/draw/openings';

export type Job = { id: number; what: 'fit' | 'joined' | 'widest'; drawing: Drawing; from: string };
const work = { fit: fitOf, joined, widest: widestOpening };
self.onmessage = async ({ data: { id, what, drawing, from } }: MessageEvent<Job>) => {
  const here = what === 'widest' || await loadKernel(from);
  self.postMessage({ id, here, answer: here ? work[what](drawing) : null });
};
