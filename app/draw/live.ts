// The open line to a drawing people work on together: connects, comes back by itself, and says who else is here.
import { useSyncExternalStore } from 'react';
import type { Flat, Patch } from '../lib/draw/flat';
import type { View } from '../lib/draw/models';
import type { Spec } from '../lib/draw/read';
import type { Version } from '../lib/draw/shelf';
import { Together, type Can } from '../lib/draw/together';
import { liveUrl } from './account';

export type Person = { seat: string; name: string; can: Can };
export type Hand = { view: View; x: number; y: number; ids: string[] }; // where someone's pointer is, and what they have picked
type Hello = { n: number; seat: string; can: Can; mine: boolean; state: Flat; links: Partial<Record<Can, string>> };
type Heard = { n?: number; hello?: Hello; people?: Person[]; patch?: Patch; ok?: 1; no?: string; state?: Flat; at?: Hand | null; seat?: string; versions?: Version[] };
export type End = 'closed' | 'deleted';
export type Seen = { on: boolean; seat: string; people: Person[]; mine: boolean; links: Partial<Record<Can, string>>; hands: Record<string, Hand> };
const nobody: Seen = { on: false, seat: '', people: [], mine: false, links: {}, hands: {} };

// Colours for people, all dark enough for white letters.
const colours = ['#b3431e', '#1f7a4d', '#7a3fb0', '#0f6f8c', '#a12c5b', '#5b6b12', '#3557c9', '#8a5a00'];
export const colourOf = (people: Person[], seat: string) => colours[Math.max(0, people.findIndex((one) => one.seat === seat)) % colours.length];

export class Live {
  with: Together;
  seen = nobody;
  private socket: WebSocket | null = null;
  private tries = 0;
  private timers: { again?: number; beat?: number; lost?: number; send?: number; hand?: number; card?: number } = {};
  private over = false;
  private latest: { spec: Spec; turn: number } | null = null;
  private lastSent = 0;
  private count = 0; // the number of the last change heard
  private hand: Hand | null | undefined;
  private watching = new Set<() => void>();
  private asked: ((list: Version[]) => void)[] = [];
  private queue: string[] = []; // versions kept while there was no connection

  constructor(readonly room: string, readonly key: string | undefined, private name: string, base: Flat | null, private on: { change: (bring: (mine: Spec | null) => Spec, turn: number, can: Can) => void; end: (why: End) => void; refused: () => void; card: (spec: Spec) => string }) {
    this.with = new Together(base);
    this.connect();
    window.addEventListener('online', this.fresh);
    document.addEventListener('visibilitychange', this.now);
  }
  watch = (one: () => void) => { this.watching.add(one); return () => { this.watching.delete(one); }; };
  look = () => this.seen;
  private show(more: Partial<Seen>) { this.seen = { ...this.seen, ...more }; this.watching.forEach((one) => one()); }
  // Back on the internet: whatever line there was may have missed something.
  private fresh = () => { this.tries = 0; if (this.socket) this.again(); else this.connect(); };
  private again() { const socket = this.socket; if (!socket) return; this.lose(socket); this.tries = 0; this.connect(); }
  private now = () => { if (document.visibilityState === 'visible' && !this.socket && !this.over) { this.tries = 0; this.connect(); } };

  private connect = () => {
    window.clearTimeout(this.timers.again);
    if (this.over || this.socket) return;
    const query = new URLSearchParams({ ...(this.key ? { key: this.key } : {}), name: this.name });
    let socket: WebSocket;
    try { socket = new WebSocket(`${liveUrl.replace(/^http/, 'ws')}/drawings/${this.room}/live?${query}`); } catch { this.later(); return; }
    this.socket = socket;
    this.timers.lost = window.setTimeout(() => this.lose(socket), 12000);
    socket.onmessage = (event) => { if (socket === this.socket) this.hear(String(event.data)); };
    socket.onclose = (event) => {
      if (socket !== this.socket) return;
      if (event.code === 4003 || event.code === 4004) { this.stop(); this.on.end(event.code === 4004 ? 'deleted' : 'closed'); return; }
      if (event.code === 4029) this.tries = Math.max(this.tries, 5);
      this.lose(socket);
    };
  };
  private lose(socket: WebSocket) {
    if (socket !== this.socket) return;
    this.socket = null;
    try { socket.close(); } catch { /* already gone */ }
    window.clearTimeout(this.timers.lost);
    window.clearInterval(this.timers.beat);
    this.with.dropped();
    this.show({ on: false, people: [], hands: {} });
    this.later();
  }
  // Spread out, so a room full of people does not come back all in the same second.
  private later() { if (this.over) return; this.tries += 1; this.timers.again = window.setTimeout(this.connect, Math.min(30000, 500 * 2 ** Math.min(this.tries, 6)) * (0.5 + Math.random() * 0.5)); }

  private hear(text: string) {
    window.clearTimeout(this.timers.lost);
    if (text === 'pong') return;
    const said = JSON.parse(text) as Heard;
    if ((said.patch || said.ok) && said.n !== undefined) { if (said.n !== this.count + 1) { this.again(); return; } this.count = said.n; }
    if (said.hello) {
      this.count = said.hello.n;
      this.tries = 0;
      this.show({ on: true, seat: said.hello.seat, mine: said.hello.mine, links: said.hello.links });
      this.change(this.with.whole(said.hello.state, said.hello.can));
      window.clearInterval(this.timers.beat);
      this.timers.beat = window.setInterval(() => { this.send('ping'); window.clearTimeout(this.timers.lost); const socket = this.socket; if (socket) this.timers.lost = window.setTimeout(() => this.lose(socket), 10000); }, 25000);
      for (const one of this.queue.splice(0)) this.send(one);
      if (this.asked.length) this.send('{"versions":true}');
    } else if (said.people) {
      this.show({ people: said.people, hands: Object.fromEntries(Object.entries(this.seen.hands).filter(([seat]) => said.people!.some((one) => one.seat === seat))) });
    } else if (said.patch) this.change(this.with.others(said.patch));
    else if (said.ok) { this.with.landed(); this.push(); }
    else if (said.no && said.state) { this.change(this.with.refused(said.state)); this.on.refused(); }
    else if (said.versions) { for (const done of this.asked.splice(0)) done(said.versions); }
    else if (said.seat) { const { [said.seat]: _, ...rest } = this.seen.hands; const at = said.at; this.show({ hands: at && ['front', 'side', 'top'].includes(at.view) && Number.isFinite(at.x) && Number.isFinite(at.y) ? { ...rest, [said.seat]: { ...at, ids: Array.isArray(at.ids) ? at.ids.map(String).slice(0, 30) : [] } } : rest }); }
  }
  private change(bring: (mine: Spec | null) => Spec) { this.on.change(bring, this.with.turn, this.with.can); }
  private send(text: string) { if (this.socket?.readyState === 1 && this.seen.on) { this.socket.send(text); return true; } return false; }

  // The screen as it now stands. Sent a few times a second with company, and once the hand has stopped without.
  have(spec: Spec, turn: number) {
    this.latest = { spec, turn };
    window.clearTimeout(this.timers.card);
    if (this.with.can === 'change') this.timers.card = window.setTimeout(this.card, 4000);
    const alone = this.seen.people.length < 2;
    if (alone) window.clearTimeout(this.timers.send);
    else if (this.timers.send) return;
    this.timers.send = window.setTimeout(this.push, alone ? 700 : Math.max(0, 180 - (Date.now() - this.lastSent)));
  }
  private push = () => {
    window.clearTimeout(this.timers.send);
    this.timers.send = undefined;
    if (!this.latest || !this.seen.on) return;
    const patch = this.with.next(this.latest.spec, this.latest.turn);
    if (!patch) return;
    this.lastSent = Date.now();
    if (!this.send(JSON.stringify({ patch }))) this.with.dropped();
  };
  private lastCard = '';
  private card = () => { window.clearTimeout(this.timers.card); if (!this.latest || this.with.can !== 'change') return; const card = this.on.card(this.latest.spec); if (card !== this.lastCard && this.send(JSON.stringify({ card }))) this.lastCard = card; };

  point(hand: Hand | null) {
    if (this.seen.people.length < 2) return;
    this.hand = hand;
    this.timers.hand ??= window.setTimeout(() => { this.timers.hand = undefined; if (this.hand !== undefined) this.send(JSON.stringify({ at: this.hand })); this.hand = undefined; }, 250 + 40 * this.seen.people.length);
  }
  relinked(links: Record<Can, string>) { this.show({ links }); }
  callMe(name: string) { if (name && name !== this.name) { this.name = name; this.send(JSON.stringify({ name })); } }
  keep(name: string, link: string) { const text = JSON.stringify({ keep: { name, link } }); if (this.with.can === 'change' && !this.send(text)) this.queue.push(text); }
  versions() { return new Promise<Version[] | null>((done) => { this.asked.push(done); this.send('{"versions":true}'); window.setTimeout(() => done(null), 6000); }); }

  // Before leaving: whatever is still in hand goes up.
  flush = () => { this.push(); this.card(); };
  stop() {
    if (this.over) return;
    this.flush();
    this.over = true;
    Object.values(this.timers).forEach((timer) => window.clearTimeout(timer));
    window.removeEventListener('online', this.fresh);
    document.removeEventListener('visibilitychange', this.now);
    const socket = this.socket;
    this.socket = null;
    try { socket?.close(1000); } catch { /* already gone */ }
    this.show(nobody);
  }
}
const still = () => () => {};
export const useSeen = (live: Live | null) => useSyncExternalStore(live?.watch ?? still, live?.look ?? (() => nobody), () => nobody);
