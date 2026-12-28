// What can be asked of the kernel, in the background or on the page.
import { aboutOf, checkFile, crossOf, fitOf, joined, skinsOf, swingOf } from '../lib/draw/kernel';
import { lumpOf, sturdier } from '../lib/draw/lump';
import { loadWork } from '../lib/draw/load';
import { stiffenWork } from '../lib/draw/stiffen';
import { widestOpening } from '../lib/draw/openings';

export const work = { fit: fitOf, joined, widest: widestOpening, file: checkFile, cross: crossOf, swing: swingOf, about: aboutOf, skins: skinsOf, load: loadWork, stiffen: stiffenWork, lump: lumpOf, sturdier };
// These are worked out without the kernel, so they still work where it cannot load.
export const needsKernel = (what: Work) => what !== 'widest' && what !== 'load' && what !== 'stiffen';
export type Work = keyof typeof work;
export type Asked<W extends Work> = Parameters<(typeof work)[W]>[0];
export type Answer<W extends Work> = ReturnType<(typeof work)[W]>;
