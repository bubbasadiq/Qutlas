// Loads that come again and again: on and off, set down hard, or shaken on a machine or in a vehicle. Metal cracks from these long before it would bend.
// Cracking follows Eurocode 3 part 1-9. Vehicles follow the random shaking tests of ISO 16750-3, which stand for the life of the vehicle.
import type { FixingId } from './fixings.ts';
import { fixings } from './fixings.ts';
import { rulesOf } from './shop.ts';
import { isMetal, type Stuff } from './stuff.ts';

export type Life = 'often' | 'knock' | 'machine' | 'car' | 'truck' | 'engine';
const g = 9.81;
// How hard it is shaken at each speed, (m/s2)2/Hz, and for how many hours each way.
const roads: Partial<Record<Life, { hours: number; at: [number, number][] }>> = {
  car: { hours: 8, at: [[10, 20], [55, 6.5], [180, 0.25], [300, 0.25], [360, 0.14], [1000, 0.14]] },
  truck: { hours: 32, at: [[10, 18], [20, 36], [30, 36], [180, 1], [2000, 1]] },
  engine: { hours: 22, at: [[10, 10], [100, 10], [300, 0.51], [500, 20], [2000, 20]] },
};
const rough = (at: [number, number][], f: number) => { if (f <= at[0][0]) return at[0][1]; const i = at.findIndex(([n]) => n >= f); if (i < 0) return at[at.length - 1][1]; const [[a, p], [b, q]] = [at[i - 1], at[i]]; return p * (f / a) ** (Math.log(q / p) / Math.log(b / a)); };
const gain = 10; // a bolted or welded part rings up to about ten times what it is shaken by
const machine = { from: 20, to: 60, speed: 7.1 }; // running speed in turns a second, and mm/s of shake: about the worst a machine is allowed to run at

// What a part that rings at f times a second feels. range: the swing that does the same harm as all the shaking, in g. peak: the hardest single one. n: how many swings.
export function felt(life: Life, f: number): { range: number; peak: number; n: number } {
  const road = roads[life];
  if (road) {
    // Its own ringing (Miles), and what shakes it more slowly than that, which it simply follows.
    let below = 0;
    const [from, to] = [road.at[0][0], Math.min(f, road.at[road.at.length - 1][0])];
    for (let a = from; a < to; a *= 1.05) below += rough(road.at, a * 1.025) * (Math.min(to, a * 1.05) - a);
    const top = road.at[road.at.length - 1][0];
    const ring = f <= top ? (Math.PI / 2) * f * gain * rough(road.at, Math.max(f, 1)) * Math.min(1, f / from) : 0;
    const rms = Math.sqrt(ring + below) / g;
    return { range: 3.6 * rms, peak: 3 * rms, n: Math.max(1e4, Math.min(f, top) * road.hours * 3600) }; // 3.6: a random shake against a steady one, for the way cracks grow
  }
  if (life === 'machine') {
    let most = 0;
    for (let h = machine.from; h <= machine.to; h += 0.5) { const r = h / f; const lift = Math.min(gain, 1 / Math.max(1e-6, Math.hypot(1 - r * r, r / gain))); most = Math.max(most, (Math.SQRT2 * 2 * Math.PI * h * (machine.speed / 1000) * lift) / g); }
    return { range: 2 * most, peak: most, n: 1e8 };
  }
  return { range: 0, peak: 0, n: 1e6 };
}
// How big a swing in stress it can take n times without cracking. detail: what it would take two million times, N/mm2.
export function lasting(detail: number, n: number): number {
  const D = 0.737 * detail;
  const at = n <= 5e6 ? detail * (2e6 / Math.max(n, 1e4)) ** (1 / 3) : n < 1e8 ? D * (5e6 / n) ** (1 / 5) : 0.549 * D;
  return at / 1.35;
}
export type Detail = 'plain' | 'hole' | 'weld';
const steels: Record<Detail, number> = { plain: 125, hole: 90, weld: 63 }; // laser cut edges, bolt holes, and the toe of a fillet weld
// The same for a material. Welds and holes make no difference to the grain of wood.
export function lastingIn(m: Stuff, detail: Detail, n: number): number {
  const { allow } = rulesOf(m);
  if (!isMetal(m)) return allow * (n > 5e6 ? 0.3 : 0.5);
  return Math.min(allow * 1.5, lasting(steels[detail], n) * (m === 'aluminium' ? 0.4 : m === 'brass' || m === 'copper' ? 0.5 : 1));
}
// How much harder a swing is on a joint than the same push standing still.
export function tiring(how: FixingId, n: number): number {
  const { kind, makes } = fixings[how];
  if (kind === 'Weld' || kind === 'Solder') return makes === 'dots' ? 90 / lasting(45, n) : ['vee', 'doublevee', 'bevel', 'ugroove'].includes(how) ? 140 / lasting(71, n) : 135 / lasting(36, n);
  if (kind === 'Bolt and screw') return 128 / lasting(100, n);
  if (kind === 'Rivet') return 128 / lasting(how === 'solid' || how === 'lockbolt' ? 90 : 50, n);
  return n > 5e6 ? 3.3 : 2;
}
// Something set down from a little way up lands harder than it weighs, and more so the stiffer it is. drop and dip in mm.
export const landing = (dip: number, drop = 20) => Math.min(60, 1 + Math.sqrt(1 + (2 * drop) / Math.max(dip, 0.01)));
