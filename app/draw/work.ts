// What can be asked of the kernel, in the background or on the page.
import { aboutOf, checkFile, crossOf, fitOf, joined, swingOf } from '../lib/draw/kernel';
import { widestOpening } from '../lib/draw/openings';

export const work = { fit: fitOf, joined, widest: widestOpening, file: checkFile, cross: crossOf, swing: swingOf, about: aboutOf };
// The widest opening is measured without the kernel, so it still works where the kernel cannot load.
export const needsKernel = (what: Work) => what !== 'widest';
export type Work = keyof typeof work;
export type Asked<W extends Work> = Parameters<(typeof work)[W]>[0];
export type Answer<W extends Work> = ReturnType<(typeof work)[W]>;
