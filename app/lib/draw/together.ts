// One screen's side of a drawing people work on together. It knows what everyone has agreed on (base), sends what this screen
// has that the rest do not, and fits what others did underneath work still in hand. Nothing here touches the page or the network.
import { aboutComments, apply, diff, flatten, isEmpty, raise, withoutStale, type Flat, type Patch } from './flat.ts';
import { sane } from './link.ts';
import type { Spec } from './read.ts';

export type Can = 'change' | 'note' | 'look';

export class Together {
  base: Flat | null; // null until the drawing has arrived
  can: Can = 'change';
  turn = 0; // goes up each time others change the drawing. A screen still showing an older turn has nothing to send yet
  private sending: Patch | null = null;
  private log: Patch[] = []; // what others did, for undo
  private before = new Map<string, unknown>(); // what each value was before others changed it, since this hand last touched the screen
  constructor(base: Flat | null) { this.base = base; }

  private fit(next: Flat, patch: Patch) {
    const old = this.base ?? {};
    this.base = next;
    this.turn += 1;
    this.log.push(patch);
    for (const key of Object.keys(patch)) if (!this.before.has(key)) this.before.set(key, old[key] ?? null);
    return (mine: Spec | null): Spec => {
      const kept = mine && Object.keys(old).length ? this.mayDo(diff(old, flatten(mine))) : {};
      return sane(raise(apply(next, kept))) ?? sane(raise(next)) ?? mine ?? raise(next);
    };
  }
  private mayDo(patch: Patch): Patch { return this.can === 'change' ? patch : this.can === 'look' ? {} : Object.fromEntries(Object.entries(patch).filter(([key]) => aboutComments(key))); }

  // Each of these gives back how to bring the drawing on screen up to date.
  whole(state: Flat, can: Can) { this.can = can; this.sending = null; return this.fit(state, diff(this.base ?? {}, state)); }
  others(patch: Patch) { return this.fit(apply(this.base ?? {}, patch), patch); }
  refused(state: Flat) { this.sending = null; const back = this.fit(state, diff(this.base ?? {}, state)); return () => back(null); }
  landed() { if (this.sending) this.base = apply(this.base ?? {}, this.sending); this.sending = null; }
  dropped() { this.sending = null; }

  // What to send now, if anything. One at a time, so changes arrive in the order they were made.
  next(mine: Spec, turn: number): Patch | null {
    if (!this.base || this.sending || turn !== this.turn) return null;
    const patch = this.mayDo(diff(this.base, flatten(mine)));
    if (isEmpty(patch)) return null;
    this.sending = patch;
    return patch;
  }
  waiting(mine: Spec) { return Boolean(this.base) && !isEmpty(this.mayDo(diff(this.base!, flatten(mine)))); }

  touched() { this.before.clear(); }
  // A change worked out from the drawing as this hand saw it (from), put onto the drawing as it is now.
  put(now: Spec, from: Spec, to: Spec): Spec { return sane(raise(apply(flatten(now), withoutStale(diff(flatten(from), flatten(to)), this.before)))) ?? now; }
  // Undo goes back over this screen's own work. What others did since stays.
  mark() { return this.log.length; }
  caughtUp(old: Spec, mark: number): Spec { return sane(raise(this.log.slice(mark).reduce(apply, flatten(old)))) ?? old; }
}
