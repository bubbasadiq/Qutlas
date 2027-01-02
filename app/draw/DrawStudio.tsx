'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { pictureArt, viewArt, viewSize, type View } from '../lib/draw/art';
import { choices, isMetal, stuff, thickOf, type Group, type Stuff } from '../lib/draw/stuff';
import { checksFor, factsOf } from '../lib/draw/standards';
import { lift, ownLane, putDown, setItem, setMove, shift, swapped, changedFrame, doubled, hasEdits, itemOf, itemRect, nameOf, resize, stretch, type NewItem } from '../lib/draw/edit';
import { engineerPages } from '../lib/draw/engineer';
import { sideArt, sideRows, workedPages, workedSides } from '../lib/draw/worked';
import { cuttingFile, cutListCsv, drawingPages, flatPieces, pdf } from '../lib/draw/files';
import { approved, designOf, fits, fromQuery, makeable, rounded, toQuery } from '../lib/draw/link';
import { flatten, type Flat } from '../lib/draw/flat';
import { cornersOf, crowded, draw, findModel, leaning, madeLike, models, settle, startSizes, ways, worldAt, type Drawing, type Edits, type FormItem, type Item, type Model, type Param } from '../lib/draw/models';
import { readRequest, type Spec } from '../lib/draw/read';
import { mergeNotes, newKey, nowAt, printOf, whenWas, type Note } from '../lib/draw/review';
import { all, drop, find, fromFile, iAm, keep, keepVersion as keepHere, me, restore, toFile, type Saved } from '../lib/draw/shelf';
import { hasStep, stepFile } from '../lib/draw/step';
import { holds, strongEnough, type Holds } from '../lib/draw/strength';
import { routeBrief } from '../lib/route-brief';
import type { CutLine } from '../lib/steel';
import RequestForm from '../request/RequestForm';
import { Field } from '../request/parts';
import { liveUrl, putOnline, refresh, specOf, titleOf, unsent, useAccount, type Listed } from './account';
import Comments, { type Pin } from './Comments';
import Crew from './Crew';
import Dialog from './Dialog';
import { draggedPull, draggedRib, FreeBar, freeMarks, FreeSizes, newPull, type PullChange, type RibChange } from './FreeBar';
import { BlockBar, BlockSizes, type Spot6 } from './BlockBar';
import { bitAt, bitsOf, outlineOfBit, resized, settledAt, sideAt, sideSize, spotOnSide, waysOfSide, type Bit, type Side6 } from '../lib/draw/block';
import { bodyOf } from '../lib/draw/body';
import { blocky } from '../lib/draw/lump';
import Cube, { cubeTurn } from './Cube';
import Editor, { LookFrom, type Pad, type ToolName, type Touched, type Underlay } from './Editor';
import { pngOf, skinned, stlOf } from './exports';
import { kernelReady, loadKernel, type Cross, type Fit } from '../lib/draw/kernel';
import { askKernel } from './ask-kernel';
import { fetchParts, filesFor, isPart, keepParts, partsIn, putParts } from './brought-in';
import { reachOf } from '../lib/draw/solid';
import { broughtOf, filesIn, heldCount, heldFor, onHeld } from '../lib/draw/brought';
import { clearPendingFiles, pendingWords, readPendingFiles, setPendingFiles } from '../lib/pending-files';
import { isPicture } from '../lib/files';
import { CutList, Sizes, ToFix, type Alert } from './Ready';
import Strength, { loadWords, saysLoad, usualLoad } from './Strength';
import { loadOf, type Load, type Result } from '../lib/draw/load';
import { snagsOf, type Snag } from '../lib/draw/making';
import { kitEdits, kits, sayVar, type Kit as Ready } from '../lib/draw/kits';
import { packOf } from '../lib/draw/pack';
import HoleEditor from './HoleEditor';
import Icon from './Icon';
import Inspect, { Finishing, Quick } from './Inspect';
import { Live } from './live';
import Program from './Program';
import { canProgram } from '../lib/draw/program';
import Materials, { weightOf } from './Materials';
import Menu from './Menu';
import Model3D, { type HandMode, type Mark, type Moved, type Side3, type Slice, type Touch, type View3 } from './Model3D';
import OwnShape from './OwnShape';
import Net from './Net';
import Picture from './Picture';
import Pieces from './Pieces';
import Plan from './Plan';
import { save } from './save';
import Share, { type Can } from './Share';
import Shortcuts from './Shortcuts';
import CommandBar, { Key, keyOf, NextKey, remember as lately, RightMenu } from './CommandBar';
import { carryOut, commands, everyCommand, groupOf, shortList, type Command, type Edge, type Face, type Kit } from './commands';
import Num, { UnitContext } from './Num';
import { canShape } from './Nodes';
import { fromSvg } from './svg';
import { Block, History, Names, Rules, Steps, Swings, Weighing } from './Windows';
import { fixings, type FixingId } from '../lib/draw/fixings';
import JoinPieces, { AllJoints } from './Join';
import { follow, grown, newForm, ownShape, setForm, setRibs } from '../lib/draw/craft';
import { apart as apartIn, fromDxf } from '../lib/draw/dxf';
import { put as putIn, together } from '../lib/draw/more';
import type { Spot } from '../lib/draw/outline';
import Book, { Purpose } from './Book';
import { remade } from '../lib/draw/book/make';
import { applyRules, givingWay } from '../lib/draw/rules';
import { closePage, crossPages, makingPages, patternPages } from '../lib/draw/sheets';
import { shownIn, isUnit, sum, type Unit } from '../lib/draw/sums';
import type { Order } from '../lib/draw/typed';
import { cross, dot, minus, plus, scaled, size as longOf, type Vec } from '../lib/draw/vec';
import { useLayout, useNarrow } from './panels';
import Panel, { Tabs } from './Panel';
import Speak from './Speak';
import Tips from './Tips';
import { ToolList, ToolRail } from './Tools';
import Versions from './Versions';
import Yours from './Yours';

// The lines round the side of a block that is being worked on, or round the hole in it, and where to take hold of it.
function marksOf(block: FormItem | null, bit: Bit | null, side6: Side6 | null): Mark | null {
  if (!block || !side6) return null;
  const { middle } = bodyOf(block);
  const place = (p: Vec) => worldAt(block, p[0] - middle[0], p[1] - middle[1], p[2] - middle[2]);
  const { w, h } = sideSize(block.p, side6);
  const round = block.p.round && (side6 === 'top' || side6 === 'bottom');
  const rim = (round ? outlineOfBit({ shape: 'round', w, h }) : [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]] as [number, number][]).map(([x, y]) => place(spotOnSide(block.p, side6, x, y)));
  if (!bit) return { loops: [rim] };
  const up = bit.kind === 'boss' ? -bit.d : 0;
  const { U, V } = waysOfSide(side6);
  const o = worldAt(block, 0, 0, 0);
  return { loops: [outlineOfBit(bit).map(([x, y]) => place(spotOnSide(block.p, side6, bit.x + x, bit.y + y, up)))], knob: { at: place(spotOnSide(block.p, side6, bit.x, bit.y, up)), U: minus(worldAt(block, ...U), o), V: minus(worldAt(block, ...V), o) } };
}
const sideOf: Record<View, Side3> = { front: 'front', side: 'side', top: 'top' };
const FlatOr = ({ turned = false, onFlat, onTurn }: { turned?: boolean; onFlat: () => void; onTurn: () => void }) => <div className="draw-views-pick draw-switch" role="group" aria-label="Look from"><button type="button" aria-pressed={!turned} onClick={onFlat}>Flat</button><button type="button" aria-pressed={turned} onClick={onTurn}>Turned</button></div>;
const tabs = ['3D', 'Edit', 'Drawing', 'Cut list'] as const;
const shelfOrder = ['table', 'gate', 'bed', 'cabinet', 'tank', 'bracket', 'rack', 'guard', 'solar', 'plate', 'railing', 'box', 'frame', 'channel'];
const never = () => () => {};

type State = { spec: Spec | null; notes: string[]; hint: string; asked: string; turn?: number; mark?: number; did?: string }; // did: what was done to get here // notes: asked for, but not in the drawing. hint: about the last change. asked: everything said, for the team. turn, mark: where this stands beside what others are doing, see Together
const empty: State = { spec: null, notes: [], hint: '', asked: '' };
const drawn = (reading: Extract<ReturnType<typeof readRequest>, { kind: 'drawn' }>, before: State, said: string): State => {
  const same = before.spec?.model === reading.spec.model;
  // Changing a drawing by words keeps what belongs to it. Something new starts clean.
  const own = same ? { id: before.spec!.id, name: before.spec!.name, notes: before.spec!.notes, locked: before.spec!.locked, ok: before.spec!.ok } : { id: newKey() };
  return { spec: { ...reading.spec, ...own }, hint: limitedTo(reading.limited), notes: [...new Set([...(same ? before.notes : []), ...reading.notes])], asked: same && before.asked ? `${before.asked}. ${said}` : said };
};

// What the address holds, met with what this device already has of the same drawing.
type Where = { room: string; key?: string; base: Flat | null }; // a drawing kept online
type Arrival = { state: State; can: Can; old?: { name: string; link: string }; where?: Where };
function whereOf(one: Saved | undefined, room: string, key?: string): Arrival {
  const spec = one ? specOf(one.link) : null;
  return { state: { ...empty, spec: spec && { ...spec, id: one!.id } }, can: one?.can === 'look' || one?.can === 'note' ? one.can : 'change', where: { room, key: key ?? one?.live?.key, base: spec && (one!.live?.base ?? flatten({ ...spec, id: one!.id })) } };
}
function arrive(text: string): Arrival {
  const query = new URLSearchParams(text);
  const [room, key] = (query.get('live') ?? '').split('.');
  if (liveUrl && /^[0-9a-f]{64}$/.test(room)) return whereOf(all().find((one) => one.live?.room === room), room, key || undefined);
  const spec = fromQuery(query);
  if (!spec) return { state: empty, can: 'change' };
  const from = (query.get('from') ?? '').replace(/[^\p{L}\p{N} .'-]/gu, '').slice(0, 40);
  const asked: Can = query.get('can') === 'look' ? 'look' : query.get('can') === 'note' ? 'note' : 'change';
  const entry = find(spec.id);
  const mine = entry && fromQuery(new URLSearchParams(entry.link));
  const whose = { ...spec, id: spec.id ?? newKey() };
  if (!entry || !mine) return { state: { ...empty, spec: whose }, can: asked };
  const can = entry.can ? asked : 'change';
  if (toQuery(mine) === toQuery(whose)) return { state: { ...empty, spec: mine }, can };
  const notes = mergeNotes(mine.notes, whose.notes);
  // Something this device has already seen is not a change, so an old link never undoes newer work.
  const seen = !entry.can && [entry.link, ...(entry.versions ?? []).map((one) => one.link)].some((link) => { const one = fromQuery(new URLSearchParams(link)); return one && designOf(one) === designOf(whose); });
  const next: Spec = { ...(seen ? mine : whose), notes: notes.length ? notes : undefined };
  next.ok = [whose.ok, mine.ok].find((ok) => ok && approved({ ...next, ok })) ?? next.ok;
  const news = (next.notes?.length ?? 0) > (mine.notes?.length ?? 0) || JSON.stringify(next.notes) !== JSON.stringify(mine.notes) || (approved(next) && !approved(mine));
  return {
    state: { ...empty, spec: next, hint: !seen && !entry.can ? `${from ? `Changes from ${from}` : 'The changes'} are in. What you had is under Versions.` : news && !entry.can ? `${from ? `Comments from ${from}` : 'The comments'} are in.` : '' },
    can, ...(!seen && !entry.can ? { old: { name: `Before ${from || 'it came back'}`, link: entry.link } } : {}),
  };
}
const addressNow = () => (typeof window === 'undefined' ? '' : (/part=|live=/.test(window.location.hash) ? window.location.hash : window.location.search).slice(1));

const cold: Record<string, number> = {}; // a load is on, and nothing is known yet
// What someone typed in the box before the rest of the page arrived.
const typedEarly = () => (document.querySelector<HTMLInputElement>('#draw-words')?.value ?? '');
// The box on its own, in the page from the first moment. It works on a slow line, and before anything else has loaded.
export function AskFirst() {
  return (
    <div className="draw"><form className="draw-ask" action="/draw/">
      <label htmlFor="draw-words" className="sr-only">Describe what you need</label>
      <span className="draw-words"><input id="draw-words" name="brief" placeholder="Table for 200kg" autoComplete="off" enterKeyHint="go" required /></span>
      <button type="submit" className="primary-button">Draw it</button>
    </form><script dangerouslySetInnerHTML={{ __html: "if(location.hash.length>1||location.search)document.querySelector('.draw-ask').style.display='none'" }} /></div>
  );
}

export default function DrawStudio() {
  const params = useSearchParams();
  const [brief] = useState(() => params.get('brief') ?? '');
  const [first] = useState(() => (brief ? readRequest(brief) : null));
  const [came] = useState<Arrival>(() => (first?.kind === 'drawn' ? { state: drawn(first, empty, brief), can: 'change' } : arrive(addressNow())));
  const [state, setState] = useState<State>(came.state);
  const [can, setCan] = useState<Can>(came.can);
  const [kept, setKept] = useState(Boolean(came.state.spec && first?.kind !== 'drawn')); // worth saving: opened from somewhere, or changed
  const [full, setFull] = useState(false); // this device has no room, or does not allow saving
  const [past, setPast] = useState<State[]>([]);
  const [ahead, setAhead] = useState<State[]>([]);
  const [text, setText] = useState(first && first.kind !== 'drawn' ? brief : typedEarly());
  const [early] = useState(() => document.activeElement?.id === 'draw-words'); // already typing
  const [lost, setLost] = useState(first?.kind === 'unknown' ? brief : '');
  const [own, setOwn] = useState(false);
  const [wrong, setWrong] = useState('');
  const [[left, words], setLeft] = useState<[File[], string]>([[], '']); // files that would not open
  const [opening, setOpening] = useState('');
  const [along, setAlong] = useState<{ id?: string; files: File[]; photo?: File }>({ files: [] }); // files that came with a drawing: what goes to the team, and the picture to draw over
  const stage = useRef<HTMLDivElement>(null);
  const { spec, notes, hint, asked } = state;
  const account = useAccount();
  const [where, setWhere] = useState<Where | undefined>(came.where);
  const [live, setLive] = useState<Live | null>(null);
  const [named, setNamed] = useState(() => Boolean(me()));
  const nameless = Boolean(where?.key && !named && !account);
  const latestId = useRef<string | undefined>(undefined);
  useEffect(() => { latestId.current = spec?.id; });
  useEffect(() => { void refresh(); }, []);
  useEffect(() => {
    if (!where || nameless) return;
    ownLane();
    const one = new Live(where.room, where.key, me(), where.base, {
      change: (bring, turn, can) => { setState((now) => ({ ...now, spec: bring(now.spec), turn })); setCan(can); setKept(true); },
      // Shut out, or deleted: what is on screen stays, as this person's own.
      end: (why) => {
        const old = all().find((entry) => entry.live?.room === where.room);
        if (old) drop(old.id);
        setWhere(undefined);
        setCan('change');
        setState((now) => (now.spec ? { ...now, spec: { ...now.spec, id: newKey() } } : now));
        setWrong(latestId.current ? `${why === 'deleted' ? 'This drawing was deleted' : 'You are no longer on this drawing'}. What you see is your own copy.` : why === 'deleted' ? 'That drawing was deleted.' : 'That link does not work any more. Ask for a new one.');
      },
      refused: () => setState((now) => ({ ...now, hint: 'That change could not be saved.' })),
      card: (now) => `${titleOf(now)}\n${toQuery({ ...now, notes: undefined, locked: undefined })}`,
    });
    setLive(one);
    return () => { one.stop(); setLive(null); };
  }, [where, nameless]);
  useEffect(() => { if (live && spec) live.have(spec, state.turn ?? 0); }, [live, spec, state.turn]);
  useEffect(() => {
    if (!live) return;
    const touch = () => live.with.touched();
    window.addEventListener('pointerdown', touch, true);
    window.addEventListener('keydown', touch, true);
    return () => { window.removeEventListener('pointerdown', touch, true); window.removeEventListener('keydown', touch, true); };
  }, [live]);
  // Signed in, a drawing worth keeping goes online by itself.
  const going = useRef('');
  useEffect(() => {
    if (!account || where || !kept || can !== 'change' || !spec?.id || (spec.model === 'own' && !spec.edits?.items?.length)) return;
    const timer = window.setTimeout(() => {
      if (going.current === spec.id) return;
      going.current = spec.id!;
      const id = spec.id;
      putOnline(spec, toQuery(spec)).then(({ room, base }) => { if (latestId.current === id) setWhere({ room, base }); }, (error: Error) => { if (!error.message.startsWith('No connection')) setWrong(error.message); }).finally(() => { going.current = ''; });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [account, where, kept, can, spec]);

  useEffect(() => { if (came.old && came.state.spec?.id) keepHere(came.state.spec.id, came.old.name, came.old.link); }, [came]);
  // The address always describes what is on screen, so it can be copied, refreshed or sent. It sits after the #, which browsers keep to themselves however long it gets.
  const latest = useRef('');
  useEffect(() => {
    const save = () => {
      const link = spec ? toQuery(spec) : '';
      latest.current = where ? `live=${where.room}${where.key ? `.${where.key}` : ''}` : link ? `${link}${can === 'change' ? '' : `&can=${can}`}` : '';
      if (addressNow() !== latest.current) try { window.history.replaceState(window.history.state, '', latest.current ? `${window.location.pathname}#${latest.current}` : window.location.pathname); } catch { /* the page works without it */ }
      if (spec?.id && kept && (spec.model !== 'own' || spec.edits?.items?.length)) {
        const old = find(spec.id);
        if (where && old && old.live?.room !== where.room && old.link !== link) keepHere(spec.id, 'Before working together', old.link);
        const base = live?.with.base ?? where?.base;
        setFull(!keep(spec.id, link, can === 'change' ? undefined : can, where && { room: where.room, key: where.key, ...(base && unsent(spec, base) ? { base } : {}) }));
      }
    };
    const timer = setTimeout(save, 250);
    const leave = () => { live?.flush(); save(); };
    window.addEventListener('pagehide', leave);
    return () => { clearTimeout(timer); window.removeEventListener('pagehide', leave); };
  }, [spec, can, kept, where, live]);

  const land = (next: Arrival) => { live?.flush(); setWhere(next.where); if (next.old && next.state.spec?.id) keepHere(next.state.spec.id, next.old.name, next.old.link); setPast([]); setAhead([]); setState(next.state); setCan(next.can); setKept(Boolean(next.state.spec)); setText(''); setLost(''); setWrong(''); setOwn(false); };
  // Another drawing's link pasted into this same tab.
  const landing = useRef(land);
  useEffect(() => { landing.current = land; });
  useEffect(() => { const turn = () => { if (addressNow() && addressNow() !== latest.current) landing.current(arrive(addressNow())); }; window.addEventListener('hashchange', turn); return () => window.removeEventListener('hashchange', turn); }, []);
  // Works again later without the internet.
  useEffect(() => { if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost') && document.querySelector('link[rel="manifest"]')) { navigator.serviceWorker.register('/draw-offline.js', { scope: '/draw/' }).catch(() => { /* online only */ }); void import('three').catch(() => {}); } }, []);

  const latestEdits = useRef(spec?.edits);
  useEffect(() => { latestEdits.current = spec?.edits; });
  const fresh = (next: Spec): Spec => ({ ...next, id: newKey(), notes: undefined, ok: undefined });
  const openSaved = (one: Saved) => { if (one.live && liveUrl) { land(whereOf(one, one.live.room)); show(); return; } const got = fromQuery(new URLSearchParams(one.link)); if (got) { land({ state: { ...empty, spec: { ...got, id: one.id } }, can: one.can === 'look' || one.can === 'note' ? one.can : 'change' }); show(); } };
  const openOnline = (one: Listed) => { const here = all().find((entry) => entry.live?.room === one.room); const spec = specOf(one.link); land(whereOf(here ?? (spec?.id && one.link ? { id: spec.id, link: one.link, at: one.at, can: one.can === 'change' ? undefined : one.can } : undefined), one.room)); show(); };
  const copySpec = (one: Spec) => { land({ state: { ...empty, spec: fresh(one) }, can: 'change' }); show(); };
  const openFile = async (file: File) => {
    if (!/\.(qutlas|json)$/i.test(file.name)) { await openFiles([file]); return; }
    const got = file.size < 6e7 ? fromFile(await file.text().catch(() => '')) : null;
    const next = got && arrive(got.link);
    if (!got || !next?.state.spec) { setWrong('That does not open as a Qutlas drawing.'); return; }
    const id = next.state.spec.id!;
    if (!find(id) && got.versions.length) restore({ id, link: got.link, at: nowAt(), versions: got.versions });
    keepParts(got.parts);
    land(next);
    show();
  };
  // Everything that can be worked on goes on the canvas together, as pieces. A picture goes behind, to draw over. The rest goes along to the team.
  const openFiles = async (files: File[], asked = '') => {
    setWrong('');
    setLeft([[], '']);
    const saved = files.find((one) => /\.qutlas$/i.test(one.name));
    if (saved) { await openFile(saved); return; }
    setOpening(files[0].name);
    let edits: Edits = {};
    let past = 0;
    const said: string[] = [];
    for (const file of files.filter((one) => canOpen(one.name))) {
      const came = await bringing(file, edits, past);
      if (came.why) said.push(came.why); else { edits = came.edits; past = came.past; if (came.said) said.push(came.said); }
    }
    const photo = files.find((one) => isPicture(one.name));
    setOpening('');
    if (!edits.items?.length && !photo) { setWrong(said[0] ?? 'We can open Qutlas drawings, STEP, STL, DXF, SVG and photos here.'); setLeft([files.filter((one) => one.size <= 1e7), asked]); return; }
    const first = files.find((one) => canOpen(one.name)) ?? photo!;
    const id = newKey();
    land({ state: { ...empty, hint: said.join(' '), asked, spec: { id, model: 'own', sizes: startSizes(findModel('own')!), units: 1, name: first.name.replace(/\.\w+$/, '').slice(0, 60), edits } }, can: 'change' });
    setAlong({ id, files: files.filter((one) => !isPart(one.name)), photo });
    show();
  };
  // What was picked on the homepage.
  const arrived = useRef(openFiles);
  useEffect(() => { arrived.current = openFiles; });
  useEffect(() => { const files = readPendingFiles(); if (!files.length) return; const asked = pendingWords(); clearPendingFiles(); void arrived.current(files, asked); }, []);
  // Parts it names whose shapes are kept on this device.
  const shapes = filesIn(spec?.edits).join();
  useEffect(() => { if (shapes) void fetchParts(latestEdits.current).then(() => { if (shapes.split(',').some((id) => !broughtOf(id))) setState((now) => ({ ...now, hint: 'Some parts show as boxes. Their shapes are in the Qutlas file, so ask for that.' })); }); }, [shapes]);

  const marked = (one: State): State => ({ ...one, mark: live?.with.mark() });
  const mark = () => { setPast((list) => [...list.slice(-80), marked(state)]); setAhead([]); };
  const change = (next: State, remember = true, did?: string) => {
    const count = (one: State) => one.spec?.edits?.items?.length ?? 0;
    if (count(next) > count(state) && !fits(next.spec?.edits)) { setState((now) => ({ ...now, hint: 'That is as many pieces as one drawing can hold.' })); return; }
    if (!makeable(next.spec?.edits)) { setState((now) => ({ ...now, hint: 'That is bigger than we can make.' })); return; }
    setKept(true);
    if (remember) mark();
    next = { ...next, did };
    const tidy = next.spec?.edits ? { ...next, spec: { ...next.spec, edits: rounded(next.spec.edits) } } : next;
    if (live && spec && tidy.spec && tidy.spec.id === spec.id) { const [from, to] = [spec, tidy.spec]; setState((now) => ({ ...tidy, turn: now.turn, spec: now.spec === from ? to : live.with.put(now.spec ?? from, from, to) })); return; }
    if (where) { live?.flush(); setWhere(undefined); }
    setState(tidy);
  };
  const goBack = (to: State) => {
    const next = carry(live && to.spec && spec && to.spec.id === spec.id ? { ...to, spec: live.with.caughtUp(to.spec, to.mark ?? 0) } : to);
    if (where && next.spec?.id !== spec?.id) { live?.flush(); setWhere(undefined); }
    setState((now) => ({ ...next, turn: now.turn, spec: live && next.spec && spec && now.spec && now.spec !== spec ? live.with.put(now.spec, spec, next.spec) : next.spec }));
  };
  // Going back changes the design. It never takes away what people have written.
  const carry = (to: State): State => (to.spec && spec && to.spec.id === spec.id ? { ...to, spec: { ...to.spec, notes: spec.notes, locked: spec.locked, ok: spec.ok } } : to);
  const undo = () => { if (!past.length || can !== 'change') return; setAhead([marked(state), ...ahead]); goBack(past[past.length - 1]); setPast(past.slice(0, -1)); };
  const redo = () => { if (!ahead.length || can !== 'change') return; setPast([...past, marked(state)]); goBack(ahead[0]); setAhead(ahead.slice(1)); };
  // Straight to any step, back or forward.
  const jump = (to: number) => { const all = [...past, marked(state), ...ahead]; if (to === past.length || !all[to] || can !== 'change') return; goBack(all[to]); setPast(all.slice(0, to)); setAhead(all.slice(to + 1)); };
  const told = (one: State) => one.did ? `${one.did[0].toUpperCase()}${one.did.slice(1)}` : one.spec?.edits?.items?.length || one.spec?.edits?.moved ? 'Changed by hand' : one.spec ? 'Started' : 'Nothing drawn';
  const blank = (called?: string) => { setCan('change'); change({ ...empty, spec: { id: newKey(), model: 'own', sizes: startSizes(findModel('own')!), units: 1, ...(called ? { name: called.slice(0, 60) } : {}) }, asked: called ?? '' }); setText(''); setLost(''); setOwn(false); show(); };
  const fromBook = (made: Pick<Spec, 'sizes' | 'edits' | 'name'>, asked = '', notes: string[] = []) => { setCan('change'); change({ ...empty, notes, asked, spec: { id: newKey(), model: 'own', units: 1, ...made } }); setKept(false); setText(''); setLost(''); show(); };
  const show = () => requestAnimationFrame(() => stage.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  const say = (said: string) => {
    if (!said) return;
    const reading = readRequest(said, spec);
    if (reading.kind === 'drawn') {
      change(drawn(reading, state, said));
      setOwn(false);
      setText('');
      setLost('');
      show();
    } else if (reading.kind === 'unclear') setState((now) => ({ ...now, hint: 'Say what to change, like 200mm taller, or 4 of them.' }));
    else setLost(said);
  };

  return (
    <div className="draw" onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }} onDrop={(event) => { const file = [...event.dataTransfer.files].find((one) => canOpen(one.name) || /\.qutlas$/i.test(one.name) || isPicture(one.name)); if (file) { event.preventDefault(); void openFile(file); } }}>
      {!spec && <form className="draw-ask" onSubmit={(event: FormEvent) => { event.preventDefault(); say(text.trim()); }}>
        <label htmlFor="draw-words" className="sr-only">Describe what you need</label>
        <span className="draw-words"><input id="draw-words" autoFocus={early} value={text} onChange={(event) => setText(event.target.value)} placeholder="Table for 200kg" autoComplete="off" enterKeyHint="go" /><Speak onHeard={(said, done) => { setText(said); if (done) say(said.trim()); }} /></span>
        <button type="submit" className="primary-button">Draw it</button>
      </form>}

      {lost && spec && <p className="draw-lost" role="status">We cannot draw that from words yet. <button type="button" className="text-button" onClick={() => blank(lost)}>Draw it yourself</button> or <Link href={`${routeBrief(lost)}?brief=${encodeURIComponent(lost)}`}>send it to our team</Link></p>}

      {wrong && <p className="draw-lost" role="alert">{wrong}{left.length > 0 && <> <Link href={`/project${words ? `?brief=${encodeURIComponent(words)}` : ''}`} onClick={() => setPendingFiles(left, words)}>Send it to our team</Link></>}</p>}

      <div ref={stage} className="draw-stage-top">
        {opening ? <div className="draw-studio"><div className="draw-nothing" role="status"><p>Opening {opening}</p></div></div> : own ? <OwnShape onBack={() => setOwn(false)} /> : lost && !spec ? <Purpose words={lost} onPick={fromBook} onBlank={() => blank(lost)} onBack={() => { setLost(''); setText(''); }} /> : spec
          ? <Net onBack={() => { if (past.length) undo(); else setState(empty); }}><Studio key={spec.id} along={along.id === spec.id ? along : undefined} live={live} room={where?.room} onShare={() => setKept(true)} onLeave={() => { change(empty); setText(''); setLost(''); setCan('change'); }} onCopy={() => copySpec(spec)} spec={spec} notes={notes} hint={hint} asked={asked} can={can} full={full}
              setSpec={(next, remember, did, said) => change({ ...state, spec: next, hint: said ?? '' }, remember, did)} tell={(words) => setState((now) => ({ ...now, hint: now.hint === words ? `${words} ` : words }))} history={[...past, state, ...ahead].map(told)} step={past.length} jump={jump} onSay={say} onFile={openFile} mark={mark}
              undo={past.length ? undo : undefined} redo={ahead.length ? redo : undefined} /></Net>
          : where && !wrong ? <div className="draw-studio"><div className="draw-nothing" role="status">{nameless ? <Join onDone={(name) => { iAm(name); setNamed(true); }} /> : <p>Opening the drawing</p>}</div></div>
          : <><Yours account={account} onOnline={openOnline} onOpen={openSaved} onCopy={(one) => { const got = fromQuery(new URLSearchParams(one.link)); if (got) copySpec(got); }} onFile={openFile} onSave={async (one) => { const got = fromQuery(new URLSearchParams(one.link)); await fetchParts(got?.edits); save(fileName(got), toFile(one.link, one.versions, heldFor(got?.edits)), 'application/json'); }} /><Book onPick={fromBook} usual={(find) => <Starts find={find} onBlank={() => { blank(); }} onPick={(model) => { setCan('change'); change({ ...empty, spec: { id: newKey(), model: model.id, sizes: startSizes(model), units: 1 } }); setKept(false); setText(''); setLost(''); show(); }} onKit={(kit) => { const made = kitEdits(kit); setCan('change'); change({ ...empty, spec: { id: newKey(), model: 'own', name: made.name, sizes: made.sizes, units: 1, edits: made.edits } }); setKept(false); setText(''); setLost(''); show(); }} onOwn={() => { setOwn(true); setLost(''); show(); }} />} /></>}
      </div>
    </div>
  );
}

function Join({ onDone }: { onDone: (name: string) => void }) {
  const [name, setName] = useState('');
  return <form className="draw-join" onSubmit={(event) => { event.preventDefault(); if (name.trim()) onDone(name.trim()); }}><Field label="Your name"><input autoFocus maxLength={40} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></Field><button type="submit" className="primary-button" disabled={!name.trim()}>Open the drawing</button></form>;
}

const fileName = (spec: Spec | null) => `Qutlas ${((spec?.name || (spec && findModel(spec.model)?.name)) ?? 'drawing').replace(/[^\p{L}\d ]/gu, '').trim() || 'drawing'}.qutlas`;
const limitedTo = (limited: string[]) => (limited.length ? `${limited.join(', ')} set to the nearest we can make.` : '');

// What people start from most, and any of it a search finds.
function Starts({ find, onBlank, onPick, onKit, onOwn }: { find: string; onBlank: () => void; onPick: (model: Model) => void; onKit: (kit: Ready) => void; onOwn: () => void }) {
  const ready = useMemo(() => kits.map((kit) => { const { sizes, edits } = kitEdits(kit); return { kit, drawing: draw(findModel('own')!, sizes, 1, undefined, edits) }; }), []);
  const box = { x: 0, y: 0, w: 100, h: 80 };
  const has = (name: string, words: RegExp) => !find || name.toLowerCase().includes(find) || (find.length > 3 && words.test(find));
  return (
    <>
      {!find && <li className="is-blank"><button type="button" onClick={onBlank}><svg viewBox="0 0 220 96" aria-hidden="true"><path d="M14 80C15 56 13 36 16 19c30-3 62-1 92-2 1 20-1 42 1 64M16 48c30 2 60-1 91 1" /><path className="is-tidy" d="M136 82V18h70v64M136 49h70" /></svg><strong>Draw it yourself</strong></button></li>}
      {shelfOrder.filter((id) => has(findModel(id)!.name, findModel(id)!.words)).map((id) => {
        const model = findModel(id)!;
        return <li key={id}><button type="button" onClick={() => onPick(model)}><span><Picture art={pictureArt(draw(model, startSizes(model), 1), { x: 4, y: 4, w: 92, h: 72 }, 0.3)} box={box} /></span><strong>{model.name}</strong></button></li>;
      })}
      {ready.filter(({ kit }) => has(kit.name, kit.words)).map(({ kit, drawing }) => <li key={kit.id}><button type="button" onClick={() => onKit(kit)}><span><Picture art={pictureArt(drawing, { x: 4, y: 4, w: 92, h: 72 }, 0.3)} box={box} /></span><strong>{kit.name}</strong></button></li>)}
      {!find && <li className="is-logo"><button type="button" onClick={onOwn}><span><svg viewBox="0 0 100 80" aria-hidden="true"><path d="M50 8c5 13 14 15 25 13-3 11 1 19 13 25-13 3-18 11-16 24-11-4-20 0-26 6-6-8-14-11-25-7 3-13-1-21-13-26 12-4 16-12 13-23 12 3 22 0 29-12Zm0 25a11 11 0 1 0 0 22 11 11 0 0 0 0-22Z" fill="#c3ccd5" stroke="#14152e" strokeWidth=".4" fillRule="evenodd" /></svg></span><strong>Your logo or shape</strong></button></li>}
    </>
  );
}

// The closed shapes of a cutting file or vector picture, side by side as they were, 5mm thick.
function shapesIn(name: string, words: string): NewItem[] {
  const all = /\.dxf$/i.test(name) ? fromDxf(words) : fromSvg(words);
  if (!all) return [];
  const boxes = apartIn(all);
  return boxes.slice(0, 200).map((one): NewItem => ({ type: 'shape', shape: 'own', view: 'front', path: one.path, x: Math.round((one.x + one.w / 2) * 100) / 100, y: Math.round((one.y + one.h / 2) * 100) / 100, z: 2.5, w: one.w, h: one.h, t: 5 }));
}
const canOpen = (name: string) => isPart(name) || /\.(dxf|svg)$/i.test(name);
// One file's pieces, added to a drawing. past: where the next one goes, clear of these.
async function bringing(file: File, edits: Edits, past: number): Promise<{ edits: Edits; ids: string[]; past: number; said?: string; why?: string }> {
  const none = (why: string) => ({ edits, ids: [], past, why });
  const end = (ids: string[], next: Edits) => Math.max(past, ...(next.items ?? []).flatMap((one) => (ids.includes(one.id) && one.type !== 'bar' ? [one.x + one.w / 2 + 40] : [])));
  if (isPart(file.name)) {
    const came = await partsIn(file);
    if (came.why) return none(came.why);
    const made = putParts(edits, came, past);
    if (!fits(made.edits)) return none('That is as many pieces as one drawing can hold.');
    return { ...made, past: end(made.ids, made.edits), ...(came.gaps ? { said: `It had ${came.gaps} ${came.gaps === 1 ? 'gap' : 'gaps'}. We closed ${came.gaps === 1 ? 'it' : 'them'}.` } : {}) };
  }
  const found = shapesIn(file.name, file.size < 2e7 ? await file.text().catch(() => '') : '');
  if (!found.length) return none('We found no closed shapes in that file.');
  const made = putDown(edits, past ? found.map((one) => ({ ...one, x: one.x + past })) : found);
  return { ...made, past: end(made.ids, made.edits) };
}
const MINE = 'qutlas-parts';
type Mine = { name: string; items: NewItem[] };
const minePut = (): Mine[] => { try { const list = JSON.parse(window.localStorage.getItem(MINE) ?? '[]'); return Array.isArray(list) ? list.filter((one) => typeof one?.name === 'string' && Array.isArray(one.items)) : []; } catch { return []; } };
const UNIT = 'qutlas-unit';
const bytesOf = (url: string) => Uint8Array.from(atob(url.split(',')[1]), (letter) => letter.charCodeAt(0));

type Side = 'sizes' | 'comments' | 'tools';
function Studio({ along, live, room, onShare, spec, setSpec: put, mark, undo, redo, notes, hint, asked, can, full: noRoom, onLeave, onCopy, tell, history, step, jump, onSay, onFile }: { along?: { files: File[]; photo?: File }; onLeave: () => void; onCopy: () => void; tell: (words: string) => void; history: string[]; step: number; jump: (to: number) => void; onSay: (words: string) => void; onFile: (file: File) => void; live: Live | null; room?: string; onShare: () => void; spec: Spec; setSpec: (spec: Spec, remember?: boolean, did?: string, said?: string) => void; mark: () => void; undo?: () => void; redo?: () => void; notes: string[]; hint: string; asked: string; can: Can; full: boolean }) {
  // Someone who may only comment, or only look, changes nothing else.
  const setSpec = (raw: Spec, remember?: boolean, did?: string) => {
    let next = raw;
    let said: string | undefined;
    if (can === 'change' && raw.edits && raw.edits !== spec.edits) next = { ...raw, edits: remade(spec.edits, givingWay(spec.edits, follow(spec.edits, raw.edits))) };
    if (can === 'change' && next.edits?.more?.rules) { const done = applyRules(next.edits, next.sizes); next = { ...next, edits: done.edits }; if (done.circling) said = 'Those rules chase each other. Let one of them go.'; }
    if (can === 'change') put(next, remember, did, said); else if (can === 'note' && next.sizes === spec.sizes && next.edits === spec.edits && next.units === spec.units) put(next, false);
  };
  const keepVersion = (id: string, name: string, link: string, sent?: string) => { live?.keep(name, link); return keepHere(id, name, link, sent); };
  const model = findModel(spec.model) ?? models[0];
  const held = useSyncExternalStore(onHeld, heldCount, () => 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- shapes that arrive later are drawn when they do
  const drawing = useMemo(() => draw(model, spec.sizes, spec.units, spec.holes, spec.edits), [model, spec, held]);
  const own = model.id === 'own';
  const nothing = !drawing.solids.length;
  const sendable = !nothing || Boolean(along?.photo); // a photo says enough to ask for a price
  const [turned, setTurned] = useState(false); // in Edit, turned round in 3D instead of flat
  const [tab, setTab_] = useState<(typeof tabs)[number]>((own && !spec.edits?.more?.vars && !spec.edits?.items?.some((item) => item.type === 'form' && (item.form === 'block' || item.form === 'free' || item.form === 'flex' || item.form === 'file'))) || can === 'note' ? 'Edit' : '3D');
  const setTab = (to: (typeof tabs)[number]) => { setTab_(to); setTurned(false); };
  const in3d = tab === '3D' || turned;
  const [tool, setTool_] = useState<ToolName>(can === 'note' ? 'comment' : can === 'look' ? 'select' : own && nothing ? 'draw' : 'select');
  const setTool = (to: ToolName) => { setTool_(to); if (to !== 'select') setTurned(false); }; // drawing is done flat
  const [underlay, setUnderlay] = useState<Underlay | null>(null);
  const [team, setTeam] = useState(false);
  const [apart, setApart] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [view, setView] = useState<View>(['table', 'plate'].includes(model.id) ? 'top' : 'front');
  const [full, setFull] = useState(false); // nothing round the drawing
  const [layout, setLayout] = useLayout();
  const narrow = useNarrow();
  const [sheet, setSheet] = useState<'left' | 'right' | null>(null); // on a phone, the panel that is up
  const [pointed, setPointed] = useState<string | null>(null); // the piece under the pointer in the list
  const [side, setSide] = useState<Side>(can === 'note' ? 'comments' : 'sizes');
  const [pin, setPin] = useState<Pin | null>(null);
  const [openNote, setOpenNote] = useState<string | null>(null);
  const [window_, setWindow] = useState<'' | 'share' | 'versions' | 'keys' | 'order' | 'stuff' | 'history' | 'names' | 'rules' | 'sheet' | 'steps' | 'joints' | 'fix' | 'about' | 'program'>('');
  const [joint, setJoint] = useState<string | undefined>(); // the one being changed
  const openJoint = (key?: string) => { setJoint(key); setWindow('fix'); };
  const [slice, setSlice] = useState<Slice | null>(null);
  const [unit, setUnitNow] = useState<Unit>(() => { try { const kept = typeof window === 'undefined' ? null : window.localStorage.getItem(UNIT); return isUnit(kept) ? kept : 'mm'; } catch { return 'mm'; } });
  const [bar, setBar] = useState<{ start?: string } | null>(null); // the command bar
  const [menu, setMenu] = useState<{ x: number; y: number; dim?: string } | null>(null);
  const [touch, setTouch] = useState<{ spot: [number, number] | null; view?: View; edge?: Edge; face?: Face } | null>(null); // where the hand was when it asked for a menu
  const [shaping, setShaping] = useState<string | null>(null);
  const [node, setNode] = useState<Spot | null>(null);
  const [hand, setHand] = useState<HandMode | null>(null);
  const [plain, setPlain] = useState(false);
  const [load, setLoad] = useState<Load | null>(null);
  const [loaded, setLoaded] = useState<Result | null>(null);
  const [fixing, setFixing] = useState(false);
  const latest = useRef(spec);
  useEffect(() => { latest.current = spec; });
  const [swinging, setSwinging] = useState(false);
  const [angles, setAngles] = useState<Record<string, number>>({});
  const [next, setNext] = useState<string | null>(null); // the first of two letters
  const [mine, setMine] = useState<Mine[]>(() => (typeof window === 'undefined' ? [] : minePut()));
  const [canPaste, setCanPaste] = useState(false);
  const [taught, setTaught] = useState(() => { try { return typeof window === 'undefined' || Boolean(window.localStorage.getItem('qutlas-taught')); } catch { return true; } });
  const coarse = useSyncExternalStore(never, () => window.matchMedia('(pointer: coarse)').matches, () => false);
  const pad = useRef<Pad | null>(null);
  const view3 = useRef<View3 | null>(null);
  const find_ = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLInputElement>(null);
  const again = useRef<{ id?: string; value?: string; order?: Order } | null>(null);
  const written = spec.notes ?? [];
  const waitingFor = written.filter((note) => !note.done).length;
  const locked = (spec.locked ?? []).filter((id) => drawing.parts.some((part) => part.id === id) || itemOf(spec.edits ?? {}, id));
  const signed = approved(spec);
  const pulled = useRef<{ edits: Edits; drawing: Drawing } | null>(null);
  const byHand = changedFrame(spec.edits);
  const other = swapped(spec.edits);
  const strength = byHand || other ? null : holds(model, spec.sizes);
  const barred = ['guard', 'railing', 'gate'].includes(model.id);
  const measured = barred && hasEdits(spec.edits);
  const [opening, setOpening] = useState<{ d: number; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!measured) return;
    let gone = false;
    const wait = window.setTimeout(() => { void askKernel('widest', drawing).then((found) => { if (!gone) setOpening(found); }); }, 60);
    return () => { gone = true; window.clearTimeout(wait); };
  }, [measured, drawing]);
  const widest = measured ? opening : null;
  // Pieces run into each other only when someone has changed the drawing, so the kernel is fetched then and not before.
  const handmade = Boolean(spec.edits?.items?.length || Object.keys(spec.edits?.moved ?? {}).length || own);
  const [checked, setChecked] = useState<{ drawing: Drawing; fit: Fit | null } | null>(null);
  useEffect(() => { // once the hand has stopped, so it never slows a drag
    if (!handmade) return;
    let gone = false;
    const wait = window.setTimeout(() => { void askKernel('fit', drawing).then((fit) => { if (!gone) setChecked({ drawing, fit }); }); }, 200);
    return () => { gone = true; window.clearTimeout(wait); };
  }, [handmade, drawing]);
  const fit = handmade && checked?.drawing === drawing ? checked.fit : null;
  // Whether it can be made as drawn, looked at once the hand has stopped.
  const [looked, setLooked] = useState<{ drawing: Drawing; snags: Snag[] } | null>(null);
  useEffect(() => { const wait = window.setTimeout(() => setLooked({ drawing, snags: snagsOf(drawing, spec.edits ?? {}) }), 160); return () => window.clearTimeout(wait); }, [drawing, spec.edits]);
  const snags = looked?.drawing === drawing ? looked.snags : null;
  const weak = Boolean(strength && spec.load && strength.kg < spec.load);
  const able = weak && spec.load ? strongEnough(model.id, spec.sizes, spec.load, true) : null; // a wider one, where that is all it takes
  const stronger = able && (holds(model, able)?.kg ?? 0) >= spec.load! ? able : null;
  const used = useMemo(() => [...new Set(drawing.pieces.map((piece) => piece.material))], [drawing]);
  const weight = drawing.pieces.reduce((sum, piece) => sum + piece.kg * piece.quantity, 0) / spec.units;
  // Which parts of this design have a material to choose.
  const groups = useMemo(() => { const plain = draw(model, spec.sizes, 1, spec.holes, { ...spec.edits, made: undefined }).pieces.filter((piece) => !piece.bought).map((piece) => piece.material); return (['steel', 'wood'] as Group[]).filter((group) => plain.includes(group)); }, [model, spec]);
  const use = (group: Group, id: string) => { const made = { ...spec.edits?.made, [group]: id === group ? undefined : id, ...(group === 'wood' || model.id === 'plate' ? { thick: undefined } : {}) }; setEdits({ ...spec.edits, made: Object.fromEntries(Object.entries(made).filter(([, value]) => value !== undefined)) }); };
  const called = (param: { key: string; label: string }) => (param.key === 'tube' && spec.edits?.made?.steel === 'hardwood' ? 'Timber' : param.label);
  const boardOf = model.id === 'plate' ? (spec.edits?.made?.steel && !stuff[spec.edits.made.steel].bends ? spec.edits.made.steel : null) : spec.edits?.made?.wood ?? null; // boards in something with thicknesses of its own
  const boardNow = boardOf && (drawing.pieces.filter((piece) => piece.material === boardOf && piece.thickness && piece.thickness > 6).map((piece) => piece.thickness!)[0] ?? thickOf(boardOf, 18));
  // A bar or shape across both leaves would weld a double gate shut.
  const shut = model.id === 'gate' && spec.sizes.leaves === 2 ? [...new Set((spec.edits?.items ?? []).filter((item) => { const rect = itemRect(item, 'front'); return rect.x < spec.sizes.width / 2 - 10 && rect.x + rect.w > spec.sizes.width / 2 + 10; }).map((item) => `${nameOf(item)} joins the two leaves, so the gate will not open.`))] : [];
  const twice = doubled(drawing);
  // Things to act on come first and look different from plain facts.
  const alerts: Alert[] = [...new Set([...notes, ...shut])].map((words): Alert => ({ words })).concat(
    twice.length ? [{ words: 'Two pieces are in exactly the same place. Move or remove one.', ids: twice }] : [],
    fit && !twice.length ? [...new Map(fit.clashes.map((one) => { const names = [...one.labels].sort(); return [names.join(), names[0] === names[1] ? `Two pieces called ${names[0]} run into each other.` : `${names[0]} and ${names[1]} run into each other.`] as const; }))].slice(0, 3).map(([key, words]) => ({ words, ids: [...new Set(fit.clashes.filter((one) => [...one.labels].sort().join() === key).flatMap((one) => one.ids))] })) : [],
    fit?.apart.length ? [{ words: 'A cut goes right across a piece, so it falls in two.', ids: fit.apart.map((one) => one.id) }] : [],
    fit?.gone.length ? [{ words: 'A cut takes a whole piece away. Move the cut or remove the piece.', ids: fit.gone.map((one) => one.id) }] : [],
    (drawing.joined ?? []).filter((one) => one.trouble).slice(0, 4).map((one) => ({ words: `${fixings[one.how].name}, ${drawing.parts.find((part) => part.id === one.a)?.label ?? ''} to ${(drawing.parts.find((part) => part.id === one.b)?.label ?? '').toLowerCase()}: ${one.trouble[0].toLowerCase()}${one.trouble.slice(1)}.`, ids: [one.a, one.b] })),
    (snags ?? []).slice(0, 8).map(({ words, ids, fix }) => ({ words, ids, ...(fix ? { fix: { words: fix.words, go: () => setSpec({ ...spec, edits: fix.go(spec.edits ?? {}) }, true, fix.words) } } : {}) })),
    weak ? [{ words: `Too weak for ${spec.load}kg. ${stronger ? 'It has to be wider.' : 'Make it shorter, or use a bigger section.'}`, ...(stronger ? { fix: { words: `Make it ${stronger.width}mm wide`, go: () => setSpec({ ...spec, sizes: stronger }, true, 'Made it strong enough') } } : {}) }] : [],
    noRoom ? [{ words: 'This device has no room to save it. Save it as a file.' }] : []);
  const facts = nothing ? [] : [`About ${weightOf(weight)}${spec.units > 1 ? ' each' : ''}.`, ...(strength && !weak && !load ? [`Estimated load ${strengthWords(strength).split('. ')[0].replace('Holds about ', '')}.`] : []), ...(widest ? [`Widest opening: ${widest.d}mm.`] : []), ...factsOf(drawing).filter((check) => !(widest && check.startsWith('Clear gap')))];
  const checks = nothing ? [] : checksFor(drawing, { used: used.filter((id): id is Stuff => id !== 'panel'), own, changed: byHand || other, load: spec.load, holds: strength?.kg, widest: widest?.d }).concat((snags ?? []).map((one) => one.words), load && loaded ? [`Load worked out: ${saysLoad(drawing, load, loaded)} An estimate.`] : []); // for the workshop, with the order
  const here = picked.filter((id) => drawing.parts.some((part) => part.id === id) || itemOf(spec.edits ?? {}, id));
  // ---- working on a solid block: which side was touched, and which of its holes or pockets is being changed
  const [spot6, setSpot6] = useState<(Spot6 & { id: string }) | null>(null);
  const [bitId, setBitId] = useState<string | null>(null);
  const only = here.length === 1 ? itemOf(spec.edits ?? {}, here[0]) : undefined;
  const block = only?.type === 'form' && only.form === 'block' && !locked.includes(only.id) ? only : null;
  const free = only?.type === 'form' && only.form === 'free' && !locked.includes(only.id) ? only : null;
  const [ribId, setRibId] = useState<string | null>(null);
  const rib = free?.ribs?.find((one) => one.id === ribId) ?? null;
  const [pullId, setPullId] = useState<string | null>(null); // a place on its skin, pulled in or out
  const pull = free?.pulls?.find((one) => one.id === pullId) ?? null;
  const [placing, setPlacing] = useState(false); // the next touch on it is a new place to pull
  const freeAlone = own && spec.edits?.items?.length === 1 && spec.edits.items[0].type === 'form' && spec.edits.items[0].form === 'free';
  const bit = block ? bitsOf(block).find((one) => one.id === bitId) ?? null : null;
  const items_ = spec.edits?.items ?? [];
  const lone = own && items_.length === 1 && items_[0].type === 'form' && items_[0].form === 'block' && items_[0].view === 'front' && !items_[0].turn && !items_[0].tilt ? items_[0] : null; // the block is the whole design, so its sizes are the design's
  const side6 = bit?.on ?? (block && spot6?.id === block.id ? spot6.on : null);
  // eslint-disable-next-line react-hooks/preserve-manual-memoization -- kept by hand, so the 3D view is only told when it changes
  const marks = useMemo(() => marksOf(block, bit, side6), [block, bit, side6]);
  // eslint-disable-next-line react-hooks/preserve-manual-memoization -- the same
  const freeMark = useMemo(() => (free ? freeMarks(free, rib, pull, placing) : null), [free, rib, pull, placing]);
  const changeRibs: RibChange = (ribs, did, p) => { if (free) setEdits(setRibs(spec.edits ?? {}, free.id, ribs, p), true, did); };
  const changePulls: PullChange = (pulls, did) => { if (free) setEdits(setRibs(spec.edits ?? {}, free.id, free.ribs!, undefined, pulls), true, did); };
  const holdRib = (id: string | null) => { setRibId(id); setPullId(null); setPlacing(false); };
  const holdPull = (id: string | null) => { setPullId(id); setRibId(null); setPlacing(false); };
  const place = (on = true) => { setRibId(null); setPullId(null); setPlacing(on); if (on && !in3d) setTab('3D'); if (on && narrow) setSheet(null); };
  const pulledDot = useRef<{ item: FormItem; rib: string | null; pull: string | null } | null>(null);
  const dragDot = (key: string, by: Vec, done: boolean) => {
    if (!free) return;
    if (key[0] === '~') holdPull(key.slice(1)); else if (key[0] !== '#') holdRib(key);
    if (by.some(Boolean)) {
      if (!pulledDot.current) { pulledDot.current = { item: free, rib: ribId, pull: pullId }; mark(); }
      const from = pulledDot.current;
      const before = { ...spec.edits, items: spec.edits!.items!.map((one) => (one.id === from.item.id ? from.item : one)) };
      if (key[0] === '~' || from.pull) setEdits(setRibs(before, free.id, from.item.ribs!, undefined, draggedPull(from.item, key, by, from.pull)), false, 'Pulled its surface');
      else setEdits(setRibs(before, free.id, draggedRib(from.item, key, by, from.rib)), false, key[0] === '#' ? 'Changed a section' : 'Moved a section');
    }
    if (done) pulledDot.current = null;
  };
  const workOn = (id: string | null, touch?: Touch) => {
    const item = id ? itemOf(spec.edits ?? {}, id) : undefined;
    if (placing && free && item === free && touch?.at) { const made = newPull(free, touch.at); if (made) { changePulls(made.pulls, 'Pulled its surface'); holdPull(made.id); } else setPlacing(false); return; }
    if (item?.type !== 'form' || item.form !== 'block' || !touch?.at || !touch.out) { setBitId(null); setSpot6(null); return; }
    const o = worldAt(item, 0, 0, 0);
    const { middle } = bodyOf(item);
    const inside = (p: Vec) => ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec[]).map((way) => dot(p, minus(worldAt(item, ...way), o))) as Vec;
    const at = plus(inside(minus(touch.at, o)), middle);
    setBitId(bitAt(item, at)?.id ?? null);
    const side = sideAt(item, at, inside(touch.out));
    setSpot6(side && { ...side, id: item.id });
  };
  const changeBlock = (change: Partial<FormItem>, did: string) => { if (block) setEdits(setForm(spec.edits ?? {}, block.id, change), true, did); };
  const slid = useRef<{ x: number; y: number } | null>(null);
  const slideBit = (dx: number, dy: number, done: boolean) => {
    if (!block || !bit) return;
    if (!slid.current) { slid.current = { x: bit.x, y: bit.y }; if (!done) mark(); }
    const from = slid.current;
    const [x, y] = settledAt(block.p, bit.on, from.x + dx, from.y + dy);
    if (x !== bit.x || y !== bit.y) setEdits(setForm(spec.edits ?? {}, block.id, { cuts: bitsOf(block).map((one) => (one.id === bit.id ? { ...one, x, y } : one)) }), false, 'Moved it');
    if (done) slid.current = null;
  };
  // Hidden pieces are still made and counted. They are only out of the way.
  const hidden = spec.edits?.more?.hidden;
  const unhidden = useMemo(() => (hidden ? { ...drawing, solids: drawing.solids.filter((solid) => !hidden[solid.part ?? '']), parts: drawing.parts.filter((part) => !hidden[part.id]), fixed: drawing.fixed?.filter((solid) => { const one = drawing.joined?.find((each) => each.key === solid.joint); return !one || !(hidden[one.a] || hidden[one.b]); }) } : drawing), [drawing, hidden]);
  // Cut open, a lattice is unhidden as it will be printed. It is worked out in the background, once the hand has stopped.
  const [opened, setOpened] = useState<{ of: Drawing; drawing: Drawing | null } | null>(null);
  const cored = Boolean(slice) && unhidden.solids.some((solid) => solid.core);
  useEffect(() => {
    if (!cored) return;
    let gone = false;
    const wait = window.setTimeout(() => { void askKernel('inside', unhidden).then((inside) => { if (!gone) setOpened({ of: unhidden, drawing: inside }); }); }, 200);
    return () => { gone = true; window.clearTimeout(wait); };
  }, [cored, unhidden]);
  const seen = (cored && opened?.of === unhidden && opened.drawing) || unhidden;
  // Pieces shaped by others need the kernel before their pictures are right.
  const shaped = drawing.solids.some((solid) => solid.less?.length || solid.more?.length || solid.only?.length);
  const [, setHere] = useState(kernelReady);
  useEffect(() => { if (shaped && !kernelReady()) void loadKernel().then(setHere); }, [shaped]);
  const pieceId = drawing.solids.find((solid) => solid.part === here[0])?.piece;
  const chosen = here.length === 1 ? drawing.pieces.find((piece) => piece.key === pieceId) : undefined;
  const folded = drawing.solids.some((solid) => solid.seam);
  const flat = folded ? drawing.pieces[0].flat : undefined;
  const setEdits = (edits: Edits, remember = true, did?: string) => setSpec({ ...spec, edits: hasEdits(edits) ? edits : undefined }, remember, did);
  const title = own ? spec.name || model.name : model.name;
  const whole3 = drawing.span.map(Math.round);
  const name = own ? `${spec.units > 1 ? `${spec.units} of ` : ''}${title}, ${(spec.sizes.deep ? [whole3[0], whole3[2], whole3[1]] : [whole3[0], whole3[1]]).join(' x ')}mm` : `${spec.units > 1 ? `${spec.units} ${model.many}` : model.name}, ${model.order.map((key) => spec.sizes[key]).join(' x ')}mm`;
  const file = own ? `Qutlas ${title.replace(/[^\p{L}\d ]/gu, '')} ${whole3[0]}x${whole3[1]}` : `Qutlas ${model.name.toLowerCase()} ${model.order.map((key) => spec.sizes[key]).join('x')}`;

  // Holes placed by hand stay where they are for as long as the new size has room for them.
  const everything = (spec.edits?.items ?? []).filter((item) => item.view === 'front').map((item) => item.id);
  const change = (key: string, value: number, remember = true) => {
    if (own && key === 'tube') { // every bar drawn in the old size follows
      const [old, to] = [spec.sizes.tube, settle(model, { ...spec.sizes, tube: value }).tube];
      setSpec({ ...spec, sizes: settle(model, { ...spec.sizes, tube: to }), edits: spec.edits && { ...spec.edits, items: spec.edits.items?.map((item) => (item.type === 'bar' && item.size === old ? { ...item, size: to, z: item.z === old / 2 ? to / 2 : item.z } : item)) } }, remember);
      return;
    }
    if (key.startsWith('$')) { setSpec({ ...spec, edits: putIn(spec.edits ?? {}, 'vars', key.slice(1), String(Math.max(10, value))) }, remember, `Changed the ${key.slice(1).replace(/_/g, ' ')}`); return; }
    if (key.startsWith('#') && lone) {
      const from = pulled.current ?? { edits: spec.edits ?? {}, drawing };
      const item = itemOf(from.edits, lone.id) as FormItem;
      const to = { [key.slice(1)]: Math.max(1, Math.min(3000, value)) };
      const p = { ...item.p, ...to };
      setSpec({ ...spec, edits: setItem(setForm(from.edits, lone.id, resized(item, to)), lone.id, { x: item.x + (p.w - item.p.w) / 2, y: item.y + (p.h - item.p.h) / 2, z: item.z + ((p.round ? p.w : p.deep) - (item.p.round ? item.p.w : item.p.deep)) / 2 }) }, remember);
      return;
    }
    if (key === '@w' || key === '@h') {
      const from = pulled.current ?? { edits: spec.edits ?? {}, drawing };
      setSpec({ ...spec, edits: resize(from.edits, from.drawing, everything, 'front', key === '@w' ? { w: Math.max(60, value) } : { h: Math.max(60, value) }) }, remember);
      return;
    }
    let sizes = settle(model, { ...spec.sizes, [key]: value });
    if (spec.load && !['tube', 'thickness'].includes(key)) sizes = strongEnough(model.id, sizes, spec.load);
    const edits = spec.edits && stretch(spec.edits, draw(model, spec.sizes, 1), draw(model, sizes, 1));
    const moved = key === 'holes' ? undefined : spec.holes?.map((hole) => (key === 'hole' ? { ...hole, d: sizes.hole } : hole));
    const cut = moved && draw(model, sizes, 1, moved).pieces[0];
    setSpec({ ...spec, sizes, edits, holes: cut?.flat && !crowded(cut.flat, sizes.thickness) ? moved : undefined }, remember);
  };
  // A plate's own holes become ones you can move, copy and remove like anything else.
  const startEdit = () => {
    if (model.id !== 'plate' || !drawing.pieces[0]?.flat?.holes.length || (!spec.sizes.holes && !spec.holes)) return;
    const base = draw(model, spec.sizes, 1, spec.holes).pieces[0].flat!.holes;
    // Numbered the same way on every screen, so two people opening the editor at once do not double them.
    const from = (spec.edits?.items ?? []).reduce((most, item) => Math.max(most, Number(item.id.slice(1))), 0);
    const holes = base.map((hole, i): Item => ({ id: `+${from + i + 1}`, type: 'shape', shape: 'circle', view: 'top', x: hole.y, y: hole.x, z: spec.sizes.thickness / 2, w: hole.d, h: hole.d, t: 5, cut: true }));
    setSpec({ ...spec, sizes: { ...spec.sizes, holes: 0 }, holes: undefined, edits: { ...spec.edits, items: [...(spec.edits?.items ?? []), ...holes] } });
  };
  const mustHold = (value: number) => setSpec({ ...spec, load: value || undefined, sizes: value ? strongEnough(model.id, spec.sizes, value) : spec.sizes });
  // A design with named sizes is pulled by them: the ones called width, height and depth, or whatever stands in for them.
  const vars = spec.edits?.more?.vars;
  const named = vars ? [['width', 'across', 'length', 'base'], ['height'], ['depth']].map((names) => { const key = names.find((one) => vars[one] && /^[\d.]+$/.test(vars[one])); return key ? { key: `$${key}`, label: sayVar(key), value: Math.round(Number(vars[key])) } : null; }) : null;
  const worked = drawing.parts.flatMap((part) => { const item = spec.edits?.items?.find((one) => one.id === part.id); return item?.type === 'form' && item.form === 'block' && item.cuts?.length ? [{ item, name: part.label }] : []; });
  const barless = own && !drawing.parts.some((part) => part.kind === 'tube' || part.kind === 'slant'); // no bars, so no size of tube to choose
  const makePdf = (crosses: { axis: 0 | 1 | 2; cross: Cross }[] = []) => pdf(drawingPages({ ...drawing, checks: [...[...alerts.map((one) => one.words), ...facts, ...checks, ...(signed ? [`Approved by ${spec.ok!.who}, ${whenWas(spec.ok!.at)}.`] : [])], ...(strength ? [strengthWords(strength)] : [])] }, { title: name, about: model.params.filter((param) => !model.order.includes(param.key) && !(spec.holes && param.key === 'holes') && !(own && !spec.sizes[param.key]) && !(barless && param.key === 'tube')).map((param) => `${called(param)} ${shown(param, spec.sizes[param.key])}`).join(', '), date: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date()), block: spec.edits?.more?.sheet, dims: Object.values(spec.edits?.more?.dims ?? {}), more: [...workedPages(worked), ...crossPages(crosses), ...closePage(drawing, Object.values(spec.edits?.more?.close ?? {}), Object.values(spec.edits?.more?.dims ?? {})), ...makingPages(drawing, spec.edits?.more ?? {})], places: hasEdits(spec.edits) }));

  // The page that opens the drawing, on this site or wherever it is running.
  const linkOf = (one: Spec, more: Record<string, string> = {}) => `${window.location.origin}${window.location.pathname}#${toQuery(one)}${Object.entries(more).filter(([, value]) => value).map(([key, value]) => `&${key}=${encodeURIComponent(value)}`).join('')}`;
  const setNotes = (list: Note[]) => setSpec({ ...spec, notes: list.length ? list : undefined }, false);
  const approve = (who: string | null) => setSpec({ ...spec, ok: who ? { who, at: nowAt(), key: printOf(designOf(spec)) } : undefined }, false);
  const saveFile = () => save(fileName(spec), toFile(toQuery(spec), find(spec.id)?.versions, heldFor(spec.edits)), 'application/json');
  const showIds = (ids: string[]) => { setSide('sizes'); setSheet(null); setPicked(ids); setTool('select'); setTab('Edit'); };
  // Touching one of a group takes all of it. Touching it again, inside the group, takes just that one.
  const pick = (ids: string[]) => { const all = together(spec.edits?.more, ids); const inside = ids.length === 1 && here.length > 1 && here.includes(ids[0]); setPicked(inside ? ids : all); if (all.length) setSide('sizes'); };

  // ---- everything that can be done, and the ways of asking for it
  const setUnit = (to: Unit) => { setUnitNow(to); try { window.localStorage.setItem(UNIT, to); } catch { /* for this visit only */ } };
  const lock = (ids: string[]) => setSpec({ ...spec, locked: ids.length ? ids : undefined }, false);
  const shape = (id: string | null) => {
    setNode(null);
    if (!id) { setShaping(null); return; }
    const own_ = itemOf(spec.edits ?? {}, id);
    if (own_) { if (canShape(own_)) { setTab('Edit'); setView(own_.view); setTool('select'); setPicked([id]); setShaping(id); } else tell('This piece is changed by its sizes.'); return; }
    const made = ownShape(spec.edits ?? {}, drawing, id);
    const now = made.ids[0] ? itemOf(made.edits, made.ids[0]) : undefined;
    if (!now || !canShape(now)) { tell('This piece is changed by its sizes.'); return; }
    setEdits(made.edits, true, 'Opened its edge');
    setTab('Edit'); setView(now.view); setTool('select'); setPicked(made.ids); setShaping(now.id);
  };
  const photo = () => { const take = (tries: number) => { const url = view3.current?.photo(); if (url) save(`${file} 3D.png`, bytesOf(url), 'image/png'); else if (tries) window.setTimeout(() => take(tries - 1), 250); else tell('This device cannot make that picture.'); }; window.setTimeout(() => take(12), 60); };
  const dxfOut = () => save(`${file}.dxf`, cuttingFile(drawing.pieces), 'application/dxf');
  const stepOut = async () => { if (await loadKernel()) save(`${file}.step`, stepFile(drawing, name, new Date()), 'model/step'); };
  const stlOut = async () => { const stl = await stlOf(drawing); if (stl) save(`${file}.stl`, stl, 'model/stl'); };
  const pngOut = () => { const png = pngOf(pictureArt(drawing, { x: 0, y: 0, w: 100, h: 72 }, 0.13), title, name.replace(`${title}, `, '')); if (png) save(`${file}.png`, png, 'image/png'); };
  const pdfOut = async () => { const crosses: { axis: 0 | 1 | 2; cross: Cross }[] = []; if (shaped) await loadKernel(); if (slice) { const all = drawing.solids.flatMap(cornersOf).map((p) => p[slice.axis]); const [lo, hi] = [Math.min(...all), Math.max(...all)]; const cut = await askKernel('cross', { drawing, axis: slice.axis, at: slice.axis === 2 ? hi - (hi - lo) * slice.at : lo + (hi - lo) * slice.at }); if (cut) crosses.push({ axis: slice.axis, cross: cut }); } save(`${file}.pdf`, makePdf(crosses), 'application/pdf'); };
  const left = !folded && (narrow ? sheet === 'left' : layout.showLeft && !full);
  const right = narrow ? sheet === 'right' : layout.showRight && !full;
  const showAll = () => { setFull(false); if (!layout.showLeft && !layout.showRight) setLayout({ showLeft: true, showRight: true }); };
  const toggle = (which: 'left' | 'right') => { if (narrow) { setSheet(sheet === which ? null : which); return; } const [key, open] = which === 'left' ? ['showLeft' as const, left] : ['showRight' as const, right]; if (full) { setFull(false); setLayout({ showLeft: which === 'left', showRight: which === 'right' }); } else setLayout({ [key]: !open }); };
  const talk = () => { setSide('comments'); if (narrow) setSheet('right'); else if (!right) toggle('right'); };
  // Every way of putting it right that comes with one, a few times over, since one can uncover another.
  const fixAll = () => {
    let next = spec.edits ?? {};
    let [count, left] = [0, snagsOf(drawing, next)];
    for (let go = 0; go < 6 && left.some((one) => one.fix); go += 1) { for (const one of left) if (one.fix) { next = one.fix.go(next); count += 1; } next = applyRules(givingWay(spec.edits, next), spec.sizes).edits; left = snagsOf(draw(model, spec.sizes, 1, spec.holes, next), next); }
    if (!count) { tell(left.length ? 'These need you to choose what to change.' : 'It can be made as it is.'); return; }
    setSpec({ ...spec, edits: next }, true, 'Made it easy to make');
    tell(left.length ? `${left.length} ${left.length === 1 ? 'thing needs' : 'things need'} you to choose.` : 'It can all be made now.');
  };
  const strengthen = async () => {
    if (!load || fixing) return;
    setFixing(true);
    const from = spec;
    const made = await askKernel(blocky(drawing) ? 'sturdier' : 'stiffen', { model: model.id, sizes: spec.sizes, edits: spec.edits ?? {}, load }).finally(() => setFixing(false));
    if (!made || latest.current !== from) return; // changed by hand while it was being worked out
    const said = made.changed.map((one) => (one.startsWith('joint:') ? `the ${fixings[one.slice(6) as FixingId].name.toLowerCase()}` : one === 'tube' ? 'the tube' : one === 'thickness' ? 'the thickness' : one === 'rails' ? 'more cross rails' : one === 'block' ? 'the size of the block' : one.toLowerCase())).join(', ');
    if (made.result.worst?.id === 'wall' && !made.done) { tell('What it is bolted into is the weak part. Use more bolts, a wider plate, or bolt right through.'); if (!made.changed.length) return; }
    if (!made.changed.length) { tell('There is no bigger size to go to. Make it shorter, or add something under it.'); return; }
    setSpec({ ...spec, sizes: made.sizes, edits: hasEdits(made.edits) ? made.edits : undefined }, true, 'Made it stronger');
    tell(made.done ? `Changed ${said}.` : `Changed ${said}. It still needs ${made.changed.every((one) => one === 'thickness') || drawing.parts.every((part) => part.kind === 'board' || part.kind === 'form') ? 'to be shorter, or folded along an edge' : 'a leg or a brace'}.`);
  };
  const threeOut = async (kind: '3mf' | 'glb' | 'obj') => { const made = await skinned(drawing, kind, name); if (made) save(`${file}.${kind}`, made, { '3mf': 'model/3mf', glb: 'model/gltf-binary', obj: 'model/obj' }[kind]); else tell('This device cannot make that file.'); };
  const strengthPdf = (done: Result) => pdf(engineerPages(drawing, load!, done, { title: name, date: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()), ...loadWords(load!, done) }));
  const packOut = async () => {
    const ready = await loadKernel();
    const done = load ? loaded ?? loadOf(drawing, load) : null;
    const print = drawing.pieces.some((piece) => piece.material === 'printed') || drawing.solids.some((solid) => solid.core) ? await skinned(drawing, '3mf', name) : null;
    const pack = packOf({ print: typeof print === 'string' ? null : print, drawing, name, date: new Date(), pdf: makePdf(), step: ready && hasStep(drawing) ? stepFile(drawing, name, new Date()) : null, checks: [...alerts.map((one) => one.words), ...checks.filter((one) => !one.startsWith('Load worked out')), ...(load && done ? [`Load worked out: ${saysLoad(drawing, load, done)} An estimate.`] : [])], link: linkOf({ ...spec, notes: undefined, locked: undefined }), strength: done && !done.why ? strengthPdf(done) : null });
    save(`${file} for the workshop.zip`, pack, 'application/zip');
  };
  // Turning the design while editing. It starts from the side being drawn on, so nothing jumps.
  const cube = useRef<HTMLSpanElement>(null);
  const lift3 = () => { if (!view3.current) { setTab('3D'); return false; } if (!in3d) { view3.current.face(sideOf[view], 'now'); setTurned(true); } return true; };
  const turnRound = () => { if (lift3()) view3.current?.face('corner'); };
  const lookAt = (to: View) => { if (turned && view3.current) view3.current.face(sideOf[to], undefined, () => { setView(to); setTurned(false); }); else setView(to); };
  const toSide = (side: Side3) => { const to = (Object.keys(sideOf) as View[]).find((one) => sideOf[one] === side); if (tab === 'Edit' && to && !flat) lookAt(to); else if (lift3()) view3.current?.face(side); };
  const how3 = hand ?? (turned && !block ? 'move' : null);
  useEffect(() => { if (tab === 'Edit' && !turned && cube.current) cube.current.style.transform = cubeTurn(view === 'side' ? Math.PI / 2 : 0, view === 'top' ? 0 : Math.PI / 2); }, [tab, turned, view, nothing]);
  const sayMm = (mm: number) => `${shownIn(mm, unit)} ${unit}`;
  const act: Kit['act'] = (what) => {
    const inEdit = (work: (now: Pad) => void) => { if (pad.current) work(pad.current); else { setTab('Edit'); window.setTimeout(() => { if (pad.current) work(pad.current); }, 60); } };
    const solo = in3d && view3.current;
    ({
      undo: () => undo?.(), redo: () => redo?.(), copy: () => inEdit((now) => now.copy()), cut: () => inEdit((now) => now.cut()), paste: () => inEdit((now) => now.paste(touch?.spot ?? undefined)),
      fit: () => (solo ? view3.current!.fit() : inEdit((now) => now.fit())), fitChosen: () => inEdit((now) => now.fitChosen()), zoomIn: () => (solo ? view3.current!.zoom(1.25) : inEdit((now) => now.zoom(0.8))), zoomOut: () => (solo ? view3.current!.zoom(0.8) : inEdit((now) => now.zoom(1.25))),
      full: () => (full ? showAll() : setFull(true)), apart: () => { setSlice(null); setApart(!apart); }, slice: () => { setApart(false); setSlice(slice ? null : { axis: 0, at: 0.5 }); }, keys: () => setWindow('keys'), say: () => setBar({}), shapes: () => inEdit((now) => now.open('shapes')), letters: () => inEdit((now) => now.open('letters')),
      pdf: () => void pdfOut(), dxf: () => (flatPieces(drawing.pieces).length ? dxfOut() : tell('Nothing here is cut from sheet.')), step: () => void stepOut(), stl: () => void stlOut(), png: pngOut, csv: () => save(`${file} cut list.csv`, cutListCsv(drawing.pieces), 'text/csv'), file: () => saveFile(), picture: photo,
      load: () => { setTab('3D'); setSlice(null); setApart(false); if (narrow) setSheet(null); setLoad((now) => now ?? { ...usualLoad(model.id, drawing, spec.load), ids: here }); }, fixAll, pack: () => void packOut(), '3mf': () => void threeOut('3mf'), glb: () => void threeOut('glb'), obj: () => void threeOut('obj'),
      templates: () => { const pages = patternPages(drawing.pieces); if (pages.length) save(`${file} full size.pdf`, pdf(pages), 'application/pdf'); else tell('Nothing here needs a pattern.'); },
      open: () => opener.current?.click(), share: () => { onShare(); setWindow('share'); }, versions: () => setWindow('versions'), history: () => setWindow('history'), order: () => setTeam(true), names: () => setWindow('names'), rules: () => setWindow('rules'), sheet: () => setWindow('sheet'), steps: () => setWindow('steps'), joints: () => setWindow('joints'), fix: () => openJoint(), swing: () => { setTab('3D'); setSwinging(true); }, numbers: () => toggle('right'), pieces: () => toggle('left'),
      search: () => { if (narrow) setSheet('left'); else { setFull(false); setLayout({ showLeft: true }); } window.setTimeout(() => find_.current?.focus(), 60); }, comment: () => { if (touch?.spot) { setPin({ view: touch.view ?? view, x: touch.spot[0], y: touch.spot[1] }); setOpenNote(null); talk(); } else { setTab('Edit'); setTool('comment'); } }, stuff: () => setWindow('stuff'),
      pull: () => place(), grid: () => setLayout({ grid: !layout.grid }), round: () => (in3d ? view3.current?.face('corner') : turnRound()),
      move3: () => setHand('move'), turn3: () => setHand('turn'), stretch3: () => setHand('stretch'), dim: () => setTool('size'),
      about: () => setWindow('about'), program: () => setWindow('program'), look: () => { if (tab === 'Edit') window.setTimeout(() => pad.current?.show(), 40); }, keep: () => { const items = lift(spec.edits ?? {}, drawing, here); if (!items.length) return; const words = (here.length === 1 ? drawing.parts.find((part) => part.id === here[0])?.label : spec.edits?.more?.called?.[groupOf({ edits: spec.edits ?? {}, ids: here }) ?? '']) ?? `${here.length} pieces`; const list = [{ name: words, items }, ...mine.filter((one) => one.name !== words)].slice(0, 40); setMine(list); try { window.localStorage.setItem(MINE, JSON.stringify(list)); tell(`${words} is kept. Add it to any drawing with N M.`); } catch { tell('This device has no room to keep it.'); } },
    } as Record<typeof what, () => void>)[what]?.();
  };
  // A box or channel with sizes of its own, turned into sheet whose sides can each be changed.
  const freed = (model.id === 'box' || model.id === 'channel') && !spec.holes?.length ? () => {
    const { length: L, width: W, thickness: t } = spec.sizes;
    const item = model.id === 'box' ? newForm('tray', 'front', L / 2, spec.sizes.height / 2, W / 2, { p: { w: L, deep: W, front: spec.sizes.height, back: spec.sizes.height, left: spec.sizes.height, right: spec.sizes.height, lip: 0, t } }) : newForm('tray', 'front', L / 2, spec.sizes.sides / 2, W / 2, { p: { w: L, deep: W, front: spec.sizes.sides, back: spec.sizes.sides, left: 0, right: 0, lip: 0, t } });
    setSpec({ ...spec, model: 'own', name: model.name, sizes: startSizes(findModel('own')!), holes: undefined, edits: { ...putDown({}, [item]).edits, made: spec.edits?.made } }, true, 'Opened every side');
    setTab('3D');
  } : null;
  const kit: Kit = {
    drawing: unhidden, edits: spec.edits ?? {}, ids: here, view: touch?.view ?? view, tab: in3d ? '3D' : tab, own: true, spot: touch?.spot ?? null, node, edge: touch?.edge ?? null, face: touch?.face ?? null, shaping, unit, can, can_undo: Boolean(undo), can_redo: Boolean(redo), tool, full, apart, slicing: Boolean(slice), hiding: Boolean(hidden), locked, clip: canPaste, mine, tube: spec.sizes.tube ?? 40,
    change: (edits, did) => setEdits(edits, true, did), choose: (ids) => { setPicked(ids); if (ids.length && tool === 'draw') setTool('select'); }, go: (to) => { if (to === 'Edit') startEdit(); setTab(to); }, setView, setTool, shape, setNode, setUnit, lock, act, say: tell,
  };
  const done = () => { setBar(null); setMenu(null); setTouch(null); };
  const closeMenu = useCallback(() => { setMenu(null); setTouch(null); }, []);
  const ran = (command: Command, value?: string) => { lately(command.id); if (!['undo', 'redo', 'keys', 'history'].includes(command.id)) again.current = { id: command.id, value }; };
  const run = (command: Command) => { if (command.run) { ran(command); setMenu(null); command.run(); setTouch(null); } else { setMenu(null); setBar({ start: command.id }); } };
  const repeatLast = () => {
    const last = again.current;
    if (!last) return false;
    if (last.order) { carryOut(kit, last.order); return true; }
    const command = commands(kit).find((one) => one.id === last.id);
    if (!command) return false;
    if (command.run) command.run(); else if (last.value === undefined) setBar({ start: command.id }); else if (command.ask) { const n = sum(last.value, command.ask.plain ? 'mm' : unit); if (n !== null) command.ask.go(n); } else if (command.text) command.text.go(last.value); else command.pick?.().find((one) => one.words === last.value)?.run();
    return true;
  };
  const waiting_ = useRef(0);
  const press = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || bar || menu || window_ || team) return;
    const target = event.target as Element;
    if (document.querySelector('dialog[open]')) return;
    const typing = target.closest?.('input,textarea,select,[contenteditable]');
    const key = keyOf(event);
    if (key === 'Ctrl K') { event.preventDefault(); setBar({}); return; }
    if (typing || ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(event.key)) return;
    if (event.key === 'Enter' && target.closest?.('button,a,summary')) return;
    window.clearTimeout(waiting_.current);
    const all = commands(kit);
    if (next) {
      setNext(null);
      if (key === 'Escape') { event.preventDefault(); return; }
      const two = all.find((one) => one.key === `${next} ${key}`);
      if (two) { event.preventDefault(); run(two); return; }
      event.preventDefault();
      return;
    }
    if (key === 'Enter') { if (shaping) { event.preventDefault(); shape(null); } else if (repeatLast()) event.preventDefault(); return; }
    if (key === 'Escape') { if (placing || pull || rib) { event.preventDefault(); holdRib(null); } else if (hand) { event.preventDefault(); setHand(null); } else if (in3d && here.length) { event.preventDefault(); setPicked([]); } return; }
    const one = all.find((each) => each.key === key);
    if (/^[A-Z]$/.test(key) && all.some((each) => each.key?.startsWith(`${key} `))) {
      event.preventDefault();
      setNext(key);
      waiting_.current = window.setTimeout(() => { setNext(null); if (one) run(one); }, one ? 700 : 6000);
      return;
    }
    if (one) { event.preventDefault(); run(one); }
  };
  const pressing = useRef(press);
  useEffect(() => { pressing.current = press; });
  useEffect(() => { const down = (event: KeyboardEvent) => pressing.current(event); document.addEventListener('keydown', down); return () => { document.removeEventListener('keydown', down); window.clearTimeout(waiting_.current); }; }, []);
  // A touch in 3D, turned into a place in the view that looks straight at that side.
  const onTouch3 = ({ id, x, y, at, out }: Touch) => {
    if (id && !here.includes(id) && !locked.includes(id)) setPicked(together(spec.edits?.more, [id]));
    if (!id) setPicked([]);
    setNode(null);
    setMenu({ x, y });
    if (!at || !out) { setTouch(null); return; }
    const facing = [0, 1, 2].find((i) => Math.abs(out[i]) > 0.99);
    const look: View = facing === undefined ? 'front' : (['side', 'top', 'front'] as const)[facing];
    const { across, up } = ways[look];
    const part = drawing.parts.find((one) => one.id === id);
    let face: Face | undefined;
    if (facing === undefined && part?.kind === 'board') { const n = scaled(cross(part.u, part.v), 1 / longOf(cross(part.u, part.v))); if (Math.abs(dot(n, out)) > 0.99) { const d = minus(at, part.at); face = { x: Math.round(dot(d, part.u) / longOf(part.u)), y: Math.round(dot(d, part.v) / longOf(part.v)) }; } }
    setTouch({ spot: [Math.round(at[across]), Math.round(at[up])], view: look, ...(face ? { face } : {}) });
  };
  const onTouch2 = ({ x, y, id, spot, edge, dim }: Touched) => { setMenu({ x, y, dim }); if (!edge && node && !id) setNode(null); setTouch({ spot, ...(edge ? { edge } : {}) }); };
  // A piece moved, turned or stretched by hand in 3D.
  const oneItem = here.length === 1 ? itemOf(spec.edits ?? {}, here[0]) : undefined;
  const basis = oneItem ? ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec[]).map((p) => minus(worldAt(oneItem, ...p), worldAt(oneItem, 0, 0))) as [Vec, Vec, Vec] : null;
  const onMoved = (moved: Moved) => {
    const edits = spec.edits ?? {};
    if (moved.how === 'move') { setEdits(shift(edits, here, 'front', ...(moved.by.map((n) => Math.round(n * 10) / 10) as Vec)), true, 'Moved it'); return; }
    if (moved.how === 'turn') {
      const items = here.flatMap((id) => itemOf(edits, id) ?? []);
      if (!items.length) { tell('Only pieces you added can be turned.'); return; }
      setEdits(items.reduce((next_, item) => setItem(next_, item.id, leaning(item, moved.turn)), edits), true, 'Turned it');
      return;
    }
    const [sx, sy, sz] = moved.by.map((n) => Math.max(0.05, Math.abs(n)));
    const n1 = (n: number) => Math.max(1, Math.round(n * 10) / 10);
    if (oneItem?.type === 'bar') setEdits(setItem(edits, oneItem.id, { length: Math.min(6000, n1(oneItem.length * sx)) }), true, 'Stretched it');
    else if (oneItem?.type === 'shape') setEdits(setItem(edits, oneItem.id, { w: n1(oneItem.w * sx), h: n1(oneItem.h * (oneItem.shape === 'circle' ? sx : sy)), t: oneItem.t > 12 || sz > 1.5 ? n1(oneItem.t * sz) : oneItem.t } as Partial<Item>), true, 'Stretched it');
    else if (oneItem?.type === 'form' && oneItem.form === 'block') setEdits(setForm(edits, oneItem.id, resized(oneItem, { w: n1(oneItem.p.w * sx), h: n1(oneItem.p.h * sy), deep: n1(oneItem.p.deep * sz) })), true, 'Stretched it');
    else if (oneItem?.type === 'form' && oneItem.form === 'file') setEdits(setForm(edits, oneItem.id, { p: { ...oneItem.p, w: n1(oneItem.p.w * sx), h: n1(oneItem.p.h * sy), deep: n1(oneItem.p.deep * sz) } }), true, 'Stretched it');
    else if (oneItem?.type === 'form') setEdits(setForm(edits, oneItem.id, grown(oneItem, n1(oneItem.w * sx), n1(oneItem.h * sy))), true, 'Stretched it');
    else { const part = drawing.parts.find((one) => one.id === here[0]); if (part?.kind === 'tube') setEdits(setMove(edits, part.id, { run: n1(part.length * [sx, sy, sz][part.axis]) }), true, 'Stretched it'); else if (part?.kind === 'board') setEdits(setMove(edits, part.id, { w: n1(longOf(part.u) * [sx, sy, sz][part.u.findIndex((n) => Math.abs(n) > 0.5)]), h: n1(longOf(part.v) * [sx, sy, sz][part.v.findIndex((n) => Math.abs(n) > 0.5)]) }), true, 'Stretched it'); }
  };
  const bringIn = async (file_: File) => {
    if (!canOpen(file_.name)) { onFile(file_); return; }
    if (isPart(file_.name)) tell(`Opening ${file_.name}`);
    const now = latest.current;
    const right = isPart(file_.name) && drawing.solids.length ? Math.max(...drawing.solids.map((one) => reachOf(one).hi[0])) + 40 : 0;
    const made = await bringing(file_, now.edits ?? {}, right);
    if (made.why) { tell(made.why); return; }
    if (latest.current !== now) { tell('The drawing changed while that was opening. Bring it in again.'); return; }
    setEdits(made.edits, true, `Opened ${file_.name}`.slice(0, 60));
    tell(made.said ?? '');
    setPicked(made.ids);
    if (isPart(file_.name)) { setTab('3D'); return; }
    setTab('Edit'); setView('front');
    window.setTimeout(() => pad.current?.fit(), 80);
  };
  // eslint-disable-next-line react-hooks/refs -- the commands only touch refs once they are run
  const listed = bar || menu || next ? commands(kit) : [];
  // eslint-disable-next-line react-hooks/refs -- the same
  const short = menu ? shortList(kit, listed) : [];
  // eslint-disable-next-line react-hooks/refs -- the same
  const every = window_ === 'keys' ? everyCommand(kit) : [];
  const tools = { all: () => commands({ ...kit, spot: null }), tool, onNeeds: tell, onPick: (command: Command) => { if (narrow) setSheet(null); run(command); } };
  const dimOff: Command[] = menu?.dim ? [{ id: 'dim-off', words: 'Take this size off', group: 'Sizes', bad: true, run: () => setEdits(putIn(spec.edits ?? {}, 'dims', menu.dim!, undefined), true, 'Took a size off') }] : [];
  const broken = spec.edits?.more?.rules ? applyRules(spec.edits, spec.sizes).broken : [];
  const fileMenu = (
    <Menu label="File" icon="file">
              <button type="button" onClick={saveFile}>Save as a file<i>Qutlas</i></button>
              {can === 'change' && <button type="button" onClick={() => act('open')}>Open or bring in<i>DXF, SVG, STEP</i></button>}
              <button type="button" onClick={() => setWindow('versions')}>Versions</button>
              <hr />
              <button type="button" onClick={() => void packOut()}>Everything for the workshop<i>ZIP</i></button>
              <button type="button" onClick={() => void pdfOut()}>Drawing<i>PDF</i></button>
              {can === 'change' && <button type="button" onClick={() => setWindow('sheet')}>Title block</button>}
              <button type="button" onClick={() => { setTab('3D'); photo(); }}>3D picture<i>PNG</i></button>
              <button type="button" onClick={pngOut}>Line picture<i>PNG</i></button>
              {flatPieces(drawing.pieces).length > 0 && <button type="button" onClick={dxfOut}>Cutting file<i>DXF</i></button>}
              {(flatPieces(drawing.pieces).length > 0 || drawing.pieces.some((piece) => piece.ends)) && <button type="button" onClick={() => act('templates')}>Full size patterns<i>PDF</i></button>}
              {hasStep(drawing) && <button type="button" onClick={() => void stepOut()}>3D file<i>STEP</i></button>}
              <button type="button" onClick={() => void threeOut('3mf')}>3D print<i>3MF</i></button>
              <button type="button" onClick={() => void stlOut()}>3D print, plain<i>STL</i></button>
              <button type="button" onClick={() => void threeOut('glb')}>3D for the web<i>GLB</i></button>
              <button type="button" onClick={() => void threeOut('obj')}>3D for drawing programs<i>OBJ</i></button>
              <button type="button" onClick={() => act('csv')}>Cut list<i>CSV</i></button>
            </Menu>
  );
  return (
    <UnitContext.Provider value={unit}>
      <div className="draw-studio" style={{ '--ws-left': `${layout.left}px`, '--ws-right': `${layout.right}px` } as CSSProperties}>
        <header className="ws-bar">
          <div>
            <button type="button" className="ws-icon ws-home" aria-label="All drawings" data-tip="All drawings" onClick={onLeave}>{narrow ? <Icon name="back" /> : <img src="/icon_logo.png" alt="" height="15" />}</button>
            {narrow ? null : own && can === 'change' ? <input className="ws-title" aria-label="What is it" placeholder="What is it?" maxLength={60} value={spec.name ?? ''} onChange={(event) => setSpec({ ...spec, name: event.target.value || undefined }, false)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur(); }} /> : <strong className="ws-title">{title}</strong>}
            {!nothing && !narrow && fileMenu}
          </div>
          <div className="draw-tabs">
            {tabs.map((item) => <button key={item} type="button" aria-pressed={tab === item} onClick={() => { if (item === 'Edit') startEdit(); setTab(item); }}>{item}</button>)}
          </div>
          <div className="draw-steps">
            {live && <Crew live={live} />}
            {can === 'change' && <><button type="button" className="ws-icon" onClick={undo} disabled={!undo} aria-label="Undo" data-tip="Undo, Ctrl Z"><Icon name="undo" /></button>
            <button type="button" className="ws-icon" onClick={redo} disabled={!redo} aria-label="Redo" data-tip="Redo, Ctrl Shift Z"><Icon name="redo" /></button>
            <button type="button" className="ws-find ws-only-big" aria-label="Commands" data-tip="Say it, or find anything, Ctrl K" onClick={() => setBar({})}><Icon name="search" /><span>Say it or find it</span><Key of="Ctrl K" /></button>
            <button type="button" className="ws-icon ws-only-small" aria-label="Commands" onClick={() => setBar({})}><Icon name="search" /></button></>}
            {can !== 'change' && <button type="button" className="secondary-button" onClick={onCopy}>Make my own copy</button>}
            {!folded && <button type="button" className="ws-icon" aria-pressed={left} aria-label="Pieces" data-tip={`${left ? 'Hide' : 'Show'} the pieces, G P`} onClick={() => toggle('left')}><Icon name="left" /></button>}
            <button type="button" className="ws-icon" aria-pressed={right} aria-label="Sizes" data-tip={`${right ? 'Hide' : 'Show'} the sizes, G N`} onClick={() => toggle('right')}><Icon name={narrow ? 'sliders' : 'right'} /></button>
            {!nothing && narrow && fileMenu}
            {!nothing && can !== 'look' && !(live && can === 'note') && <button type="button" className="draw-share" onClick={() => { onShare(); setWindow('share'); }} aria-label={can === 'note' ? 'Send it back' : 'Share'}><span>{can === 'note' ? 'Send back' : 'Share'}</span></button>}
            {!right && !narrow && sendable && can === 'change' && <button type="button" className="primary-button draw-go ws-order" onClick={() => setTeam(true)}>Send for price</button>}
          </div>
        </header>

        {left && <Panel side="left" label="Pieces" wide={layout.left} onWide={(wide) => setLayout({ left: wide })} onClose={narrow ? () => setSheet(null) : undefined}
          tabs={<Tabs label="On the left" now="pieces" list={[['pieces', 'Pieces']]} onPick={() => {}} />}>
          <Pieces drawing={drawing} edits={spec.edits ?? {}} chosen={here} setChosen={(ids) => { setPicked(ids); if (!in3d) setTab('Edit'); }} onPoint={setPointed} onEdits={(edits, did) => setEdits(edits, true, did)} onMenu={(x, y) => { setTouch(null); setNode(null); setMenu({ x, y }); }} find={find_} locked={locked} setLocked={(ids) => setSpec({ ...spec, locked: ids.length ? ids : undefined }, false)} can={can === 'change'} />
        </Panel>}

        <main className="draw-stage">
          {can === 'change' && !nothing && !taught && tab === 'Edit' && !shaping && !here.length && <p className="draw-tip"><span>{coarse ? 'Hold a finger on a piece for what you can do to it.' : <>Right click a piece for what you can do to it. <kbd>Ctrl K</kbd> finds everything.</>}</span><button type="button" className="text-button" onClick={() => { setTaught(true); try { window.localStorage.setItem('qutlas-taught', '1'); } catch { /* shown again next time */ } }}>Got it</button></p>}
          {nothing && tab !== 'Edit' && <div className="draw-nothing"><p>Nothing drawn yet.</p><button type="button" className="secondary-button" onClick={() => setTab('Edit')}>Start drawing</button></div>}
          {(tab === '3D' || tab === 'Edit') && !nothing && (
            <div className={in3d ? 'draw-3d-wrap' : 'draw-3d-wrap is-away'}>
              <Model3D away={!in3d} grid={layout.grid} words={sayMm} onLook={(round, down) => { if (cube.current) cube.current.style.transform = cubeTurn(round, down); }} drawing={seen} name={name} shape={model.id} picked={here} apart={apart} slice={slice} plain={plain} hand={can === 'change' && here.length && !load ? how3 : null} heat={load ? loaded?.use ?? cold : null} skin={load ? loaded?.skin : undefined} basis={basis} view3={view3}
                swing={Object.entries(spec.edits?.more?.swings ?? {}).map(([key, one]) => ({ ids: one.ids, at: one.at, axis: one.axis, deg: angles[key] ?? 0 }))}
                onMenu={onTouch3} onMoved={onMoved} onEdit={(id) => { if (can === 'change' && !folded && !locked.includes(id)) shape(id); }}
                onPick={(id, more, touch) => { workOn(more ? null : id, touch); if (!id || folded || locked.includes(id)) { if (!more) pick([]); } else if (more) setPicked(here.includes(id) ? here.filter((one) => one !== id) : [...here, id]); else pick([id]); }}
                handles={can !== 'change' || load || bit || free ? [] : lone ? [{ key: '#w', label: lone.p.round ? 'Across' : 'Width', value: lone.p.w }, { key: '#h', label: lone.p.round ? 'Length' : 'Height', value: lone.p.h }, lone.p.round ? null : { key: '#deep', label: 'Front to back', value: lone.p.deep }] : own && named ? named : own ? [{ key: '@w', label: 'Width', value: whole3[0] }, { key: '@h', label: 'Height', value: whole3[1] }, freeAlone ? null : { key: 'deep', label: 'Front to back', value: spec.sizes.deep, words: spec.sizes.deep ? undefined : 'Pull deep' }] : model.pull.map((key) => (key ? { key, label: model.params.find((param) => param.key === key)!.label, value: spec.sizes[key] } : null))}
                mark={load || slice || apart || hand || can !== 'change' ? (load ? null : marks) : freeMark ?? marks} onPoint={dragDot} onKnob={slideBit} onPull={(key, value) => { if (!pulled.current) { mark(); pulled.current = { edits: spec.edits ?? {}, drawing }; } change(key, value, false); }} onPulled={() => { pulled.current = null; }}>
                {() => <Picture art={pictureArt(drawing, { x: 8, y: 8, w: 84, h: 64 })} box={{ x: 0, y: 0, w: 100, h: 80 }} />}
              </Model3D>
              {tab === '3D' && load && <Strength drawing={drawing} load={load} picked={here} onLoad={setLoad} onResult={setLoaded} fixing={fixing} onFix={() => void strengthen()} onSheet={(done) => save(`${file} strength.pdf`, strengthPdf(done), 'application/pdf')} onClose={() => { setLoad(null); setLoaded(null); }} />}
              {chosen && !load && <p className="draw-chosen" role="status"><strong>{drawing.parts.find((part) => part.id === here[0])?.label}</strong>{chosen.size}</p>}
              {turned && (flat ? <FlatOr turned onFlat={() => setTab('Edit')} onTurn={() => {}} /> : <LookFrom now="turned" onView={lookAt} onTurn={() => view3.current?.face('corner')} />)}
              {tab === '3D' && (swinging || Object.keys(spec.edits?.more?.swings ?? {}).length > 0) && can === 'change' && <Swings drawing={drawing} edits={spec.edits ?? {}} change={(edits, did) => setEdits(edits, true, did)} ids={swinging ? here : []} angles={angles} setAngles={setAngles} />}
              {in3d && <div className="draw-dock">
                {free && can === 'change' && !load && !slice && !apart && !hand && <FreeBar item={free} rib={rib} pull={pull} placing={placing} sizes={narrow || !right} onRib={holdRib} onChange={changeRibs} onPull={holdPull} onPulls={changePulls} onPlacing={place} />}
                {block && can === 'change' && !load && !slice && !apart && !hand && <BlockBar sizes={narrow || !right} item={block} spot={spot6?.id === block.id ? spot6 : null} bit={bit} onBit={(to) => setBitId(to)} onChange={changeBlock} />}
                {narrow && here.length > 0 && can === 'change' && !free && !block && !load && !slice && !apart && <div className="draw-options is-quick"><Quick drawing={drawing} edits={spec.edits ?? {}} ids={here} view={turned ? view : 'front'} onChange={(edits) => setEdits(edits)} setChosen={pick} onJoin={() => openJoint()} onAsk={(id) => { const one = commands(kit).find((each) => each.id === id); if (one) run(one); }} /></div>}
                {slice && <div className="draw-options"><div className="draw-knife"><div className="draw-switch" role="group" aria-label="Cut from">{(['Side', 'Top', 'Front'] as const).map((words, axis) => <button key={words} type="button" aria-pressed={slice.axis === axis} onClick={() => setSlice({ ...slice, axis: axis as Slice['axis'] })}>{words}</button>)}</div><input type="range" min="2" max="100" value={Math.round(slice.at * 100)} aria-label="How far through" onChange={(event) => setSlice({ ...slice, at: Number(event.target.value) / 100 })} /></div></div>}
                <div className="draw-tools" role="toolbar" aria-label="Tools">
                  {can === 'change' && !folded && <>{([['move', 'Move', 'T M'], ['turn', 'Turn', 'T R'], ['stretch', 'Stretch', 'T S']] as [HandMode, string, string][]).map(([how, words, key]) => <button key={how} type="button" disabled={!here.length} aria-pressed={here.length > 0 && how3 === how} aria-label={words} data-tip={here.length ? `${words}, ${key}` : `Choose a piece to ${words.toLowerCase()} it`} onClick={() => setHand(hand === how ? null : how)}><Icon name={how} /><span>{words}</span></button>)}<i aria-hidden="true" /></>}
                  <button type="button" aria-label="See it all" data-tip="See it all, Shift 1" onClick={() => view3.current?.fit()}><Icon name="fit" /><span>Fit</span></button>
                  <button type="button" aria-pressed={layout.grid} aria-label="Grid" data-soft="" data-tip="Grid on or off, G L" onClick={() => setLayout({ grid: !layout.grid })}><Icon name="lines" /><span>Grid</span></button>
                  <button type="button" aria-pressed={plain} aria-label="Plain" data-tip={plain ? 'Show the materials' : 'Plain colours'} onClick={() => setPlain(!plain)}><Icon name="plain" /><span>Plain</span></button>
                  {drawing.solids.length > 1 && !folded && <button type="button" aria-pressed={apart} aria-label={apart ? 'Put together' : 'Take apart'} data-tip={`${apart ? 'Put together' : 'Take apart'}, G T`} onClick={() => { setSlice(null); setApart(!apart); }}><Icon name="apart" /><span>Apart</span></button>}
                  <button type="button" aria-pressed={Boolean(load)} aria-label={load ? 'Take the load off' : 'Put a load on it'} data-tip={load ? 'Take the load off' : 'Put a load on it, M S'} onClick={() => { if (load) { setLoad(null); setLoaded(null); } else act('load'); }}><Icon name="load" /><span>Load</span></button>
                  <button type="button" aria-pressed={Boolean(slice)} aria-label={slice ? 'Whole again' : 'Cut through'} data-tip={`${slice ? 'Whole again' : 'Cut through'}, G C`} onClick={() => { setApart(false); setSlice(slice ? null : { axis: 0, at: 0.5 }); }}><Icon name="knife" /><span>Cut</span></button>
                </div>
              </div>}
            </div>
          )}
          {tab === 'Edit' && !turned && (flat
            ? <><FlatOr onFlat={() => {}} onTurn={turnRound} /><HoleEditor flat={flat} thickness={spec.sizes.thickness} size={spec.sizes.hole ?? 10} onChange={(holes) => setSpec({ ...spec, holes: holes.map((hole) => ({ ...hole, x: Math.round(hole.x), y: Math.round(hole.y) })) })} /></>
            : <Editor grid={layout.grid} onGrid={() => setLayout({ grid: !layout.grid })} onTurn={turnRound} pointed={pointed} onTools={narrow && can === 'change' ? () => { setSide('tools'); setSheet('right'); } : undefined} pad={pad} onJoin={() => openJoint()} onMenu={onTouch2} shaping={shaping} setShaping={(id) => { if (id) shape(id); else { setShaping(null); setNode(null); } }} node={node} setNode={setNode} canPaste={setCanPaste} live={live} drawing={seen} edits={spec.edits ?? {}} view={view} setView={setView} chosen={here} setChosen={pick} locked={locked} can={can} notes={written} openNote={openNote} onNote={(id) => { setOpenNote(id); talk(); }} pin={pin} onPin={(spot) => { setPin(spot); setOpenNote(null); talk(); }} onChange={setEdits} mark={mark} full={full} onFull={() => (full ? showAll() : setFull(true))} widest={widest}
                tube={own ? spec.sizes.tube : Math.min(40, ...drawing.parts.flatMap((part) => (part.kind === 'tube' ? [part.size] : [])))} tool={tool} setTool={setTool} underlay={underlay} setUnderlay={setUnderlay} photo={along?.photo} />)}
          {(tab === '3D' || tab === 'Edit') && !nothing && <Cube cube={cube} onTurn={(dx, dy) => { if (lift3()) view3.current?.orbit(dx, dy); }} onSide={toSide} />}
          {tab === 'Drawing' && !nothing && <div className="draw-views">{(['front', 'side', 'top'] as View[]).map((view) => <Sheet key={view} drawing={drawing} view={view} />)}{worked.flatMap(({ item, name: called }) => workedSides(item).map(({ on, name: where }) => <Worked key={`${item.id}${on}`} item={item} on={on} name={worked.length > 1 ? `${called}. ${where}` : where} />))}</div>}
          {tab === 'Cut list' && !nothing && (
            <div className="draw-list"><CutList drawing={drawing} /><Plan pieces={drawing.pieces} /></div>
          )}
          {hint && <Said key={hint} words={hint} />}
        </main>

        {!narrow && !folded && can === 'change' && !full && (tab === 'Edit' || tab === '3D') && <ToolRail {...tools} onKeys={() => setWindow('keys')} />}
        {right && <Panel side="right" label="Sizes" wide={layout.right} onWide={(wide) => setLayout({ right: wide })} onClose={narrow ? () => setSheet(null) : undefined}
          tabs={<Tabs label="On the right" now={side} list={[...(narrow && can === 'change' && !folded ? [['tools', 'Tools'] as [Side, string]] : []), ['sizes', here.length && !folded && (tab === 'Edit' || tab === '3D') ? 'Piece' : 'Design'], ['comments', waitingFor ? `Comments ${waitingFor}` : 'Comments']]} onPick={setSide} />}>
          <div className="draw-panel">
            {side === 'tools' && narrow ? <ToolList {...tools} onKeys={() => setWindow('keys')} /> : side === 'comments' && !nothing ? <Comments notes={written} setNotes={setNotes} pin={pin} setPin={setPin} open={openNote} setOpen={setOpenNote} show={(note) => { if (note.view) { setView(note.view); setTab('Edit'); } }} ok={spec.ok} valid={signed} approve={approve} can={can !== 'look'} />
                : <fieldset className="draw-fields" disabled={can !== 'change'}>{here.length > 0 && !folded && (tab === 'Edit' || tab === '3D') ? <Inspect key={here.join()} onShape={() => shape(here[0])} onAsk={(id) => { const one = commands(kit).find((each) => each.id === id); if (one) run(one); }} onJoint={openJoint} model={model.id} drawing={drawing} block={block ? <BlockSizes item={block} bit={bit} onBit={setBitId} onChange={changeBlock} resize={(to) => { if (lone) change(`#${Object.keys(to)[0]}`, Object.values(to)[0]); else changeBlock(resized(block, to), 'Changed its size'); }} /> : free ? <FreeSizes item={free} rib={rib} material={(drawing.pieces.find((piece) => piece.key === pieceId)?.material ?? 'steel') as Stuff} onChange={changeRibs} onRib={holdRib} pull={pull} onPull={holdPull} onPulls={changePulls} onPlacing={place} /> : null} edits={spec.edits ?? {}} ids={here} view={view} deep={own && spec.sizes.deep > 0} onChange={setEdits} setChosen={setPicked} onLock={() => { setSpec({ ...spec, locked: [...new Set([...locked, ...here])] }, false); setPicked([]); }} /> : <>
              {narrow && (own && can === 'change' ? <input className="draw-name" aria-label="What is it" placeholder="What is it?" maxLength={60} value={spec.name ?? ''} onChange={(event) => setSpec({ ...spec, name: event.target.value || undefined }, false)} /> : <h2>{title}</h2>)}
              <div className="draw-rows">
            {spec.edits?.more?.vars && <Sizes edits={spec.edits} sizes={spec.sizes} onChange={(edits, did) => setEdits(edits, true, did)} />}
            {own && !nothing && !lone && !spec.edits?.more?.vars && <><Size param={{ key: '@w', label: 'Width', min: 60, max: 12000, step: 10, start: 0, unit: 'mm' }} value={whole3[0]} onChange={(value) => change('@w', value)} /><Size param={{ key: '@h', label: 'Height', min: 60, max: 12000, step: 10, start: 0, unit: 'mm' }} value={whole3[1]} onChange={(value) => change('@h', value)} /></>}
            {model.params.filter((param) => !(own && (nothing || spec.edits?.more?.vars) && param.key === 'deep') && !(barless && param.key === 'deep' && !spec.sizes.deep) && !((barless || (own && spec.edits?.more?.vars)) && param.key === 'tube')).filter((param) => !(boardOf && param.key === 'thickness')).filter((param) => !(param.key === 'hole' && !spec.sizes.holes && !spec.holes)).filter((param) => !(param.key === 'holes' && (spec.holes || (!spec.sizes.holes && spec.edits?.items?.some((item) => item.type === 'shape' && item.cut)))) && !(spec.sizes.shape === 1 && ['width', 'corner'].includes(param.key))).map((param) => <Size key={param.key} param={['top', 'deck'].includes(param.key) && param.names ? { ...param, names: param.names.map((words) => (words === 'Board' ? stuff[spec.edits?.made?.wood ?? 'wood'].name : words)) } : param.key === 'length' && spec.sizes.shape === 1 ? { ...param, label: 'Across' } : { ...param, label: called(param) }} value={spec.sizes[param.key]} onChange={(value) => change(param.key, value)} />)}
            {!nothing && groups.map((group) => { const now = spec.edits?.made?.[group] ?? group; return <Field key={group} label={groups.length > 1 ? (group === 'steel' ? 'Frame' : 'Boards') : 'Made of'}><select value={now} onChange={(event) => use(group, event.target.value)}>{choices(madeLike(model.id, spec.edits), group).map((id) => <option key={id} value={id}>{stuff[id].name}</option>)}</select></Field>; })}
            {!nothing && <Finishing look={spec.edits?.more?.looks?.all} metal={used.some(isMetal)} onPick={(look) => setEdits(putIn(spec.edits ?? {}, 'looks', 'all', look.f === 'raw' ? undefined : look), true, 'Changed the finish')} />}
            {!nothing && boardOf && boardNow && <Field label="Board thickness"><select value={boardNow} onChange={(event) => setEdits({ ...spec.edits, made: { ...spec.edits?.made, thick: Number(event.target.value) } })}>{stuff[boardOf].sheet.map((t) => <option key={t} value={t}>{t} mm</option>)}</select></Field>}
            {!nothing && <Size param={{ key: 'units', label: 'How many', min: 1, max: 500, step: 1, start: 1 }} value={spec.units} onChange={(value) => setSpec({ ...spec, units: Math.min(500, Math.max(1, Math.round(value))) })} />}
            {strength && <Size param={{ key: 'load', label: 'Must hold', min: 0, max: 100000, step: 10, start: 0 }} unit="kg" value={spec.load ?? 0} blank onChange={(value) => mustHold(Math.min(100000, Math.max(0, Math.round(value))))} />}
              </div>
              {!nothing && <p className="draw-more">{groups.length > 0 && <button type="button" className="text-button" onClick={() => setWindow('stuff')}>Compare materials</button>}<button type="button" className="text-button" onClick={() => act('load')}>Put a load on it</button>{can === 'change' && used.includes('steel') && <button type="button" className="text-button" onClick={() => setWindow('program')}>{Object.keys(spec.edits?.more?.told ?? {}).length ? 'Programmed steel' : 'Program the steel'}</button>}{can === 'change' && freed && <button type="button" className="text-button" onClick={freed}>Shape every side</button>}</p>}
            </>}</fieldset>}
            {side !== 'tools' && !nothing && <ToFix alerts={alerts} checked={Boolean(snags) && (!handmade || Boolean(fit))} onShow={folded ? undefined : showIds} onAll={can === 'change' ? fixAll : undefined} />}
            {side !== 'tools' && facts.length > 0 && <ul className="draw-notes">{[...new Set(facts)].map((note) => <li key={note}>{note}</li>)}</ul>}
          </div>
        </Panel>}

        {sendable && can === 'change' && <div className="draw-price">
            {!team && <div className="draw-pay"><button type="button" className="primary-button draw-go" onClick={() => setTeam(true)}>Send for price</button></div>}
        </div>}
      </div>
      <Tips />

      {window_ === 'share' && <Share parts={filesIn(spec.edits).length > 0} live={live} room={room} title={title} back={can === 'note'} linkFor={(allow, from) => linkOf(spec, { can: allow === 'change' ? '' : allow, from })} onSent={() => keepVersion(spec.id!, 'Shared', toQuery(spec))} onFile={saveFile} onClose={() => setWindow('')} />}
      {window_ === 'versions' && <Versions live={live} id={spec.id!} now={toQuery(spec)} can={can === 'change'} onUse={(link) => { const got = fromQuery(new URLSearchParams(link)); if (!got) return; keepVersion(spec.id!, 'Before going back', toQuery(spec)); setPicked([]); setSpec({ ...got, id: spec.id, notes: spec.notes, locked: spec.locked, ok: got.ok ?? spec.ok }); setWindow(''); }} onClose={() => setWindow('')} />}
      {window_ === 'stuff' && <Materials model={model} sizes={spec.sizes} edits={spec.edits ?? {}} groups={groups} onUse={use} onClose={() => setWindow('')} />}
      {window_ === 'program' && spec && <Program drawing={drawing} edits={spec.edits ?? {}} title={title} ids={here.length ? here : canProgram(drawing, spec.edits?.more)} change={(edits, did) => setEdits(edits, true, did)} onClose={() => setWindow('')} />}
      {window_ === 'keys' && <Shortcuts all={every} onClose={() => setWindow('')} />}
      {team && <Dialog wide title="Send for price" onClose={() => setTeam(false)}><TeamForm edits={spec.edits} along={along?.files} drawn={() => new File([toFile(toQuery(spec), [], heldFor(spec.edits))], fileName(spec))} link={linkOf({ ...spec, locked: undefined })} said={written.map((note) => `${note.done ? 'Settled. ' : ''}${note.who}: ${note.text}${(note.re ?? []).map((re) => ` / ${re.who}: ${re.text}`).join('')}`).join('\n')} signed={signed ? `${spec.ok!.who}, ${whenWas(spec.ok!.at)}` : ''} onSent={(reference) => keepVersion(spec.id!, `Sent ${reference}`, toQuery(spec), `Sent, ${reference}`)} model={model} name={name} drawing={drawing} load={spec.load} checks={checks} makeFiles={() => nothing ? [] : [new File([makePdf() as BlobPart], `${file}.pdf`, { type: 'application/pdf' })]} asked={asked} /></Dialog>}
      {window_ === 'history' && <History steps={history} now={step} onGo={(to) => { setWindow(''); setShaping(null); jump(to); }} onClose={() => setWindow('')} />}
      {window_ === 'names' && <Names edits={spec.edits ?? {}} sizes={spec.sizes} change={(edits, did) => setEdits(edits, true, did)} onClose={() => setWindow('')} />}
      {window_ === 'rules' && <Rules drawing={drawing} edits={spec.edits ?? {}} broken={broken} change={(edits, did) => setEdits(edits, true, did)} onClose={() => setWindow('')} />}
      {window_ === 'sheet' && <Block edits={spec.edits ?? {}} change={(edits, did) => setEdits(edits, true, did)} onClose={() => setWindow('')} />}
      {window_ === 'joints' && <AllJoints drawing={drawing} edits={spec.edits ?? {}} change={(edits, did) => setEdits(edits, true, did)} onOpen={openJoint} onClose={() => setWindow('')} />}
      {window_ === 'fix' && <JoinPieces key={joint ?? here.join()} drawing={drawing} edits={spec.edits ?? {}} ids={here} start={joint} pulls={load ? loaded?.pulls : undefined} change={(edits, did) => setEdits(edits, true, did)} onClose={() => setWindow('')} />}
      {window_ === 'about' && <Weighing drawing={drawing} ids={here} units={spec.units} onClose={() => setWindow('')} />}
      {window_ === 'steps' && <Steps drawing={drawing} edits={spec.edits ?? {}} change={(edits, did) => setEdits(edits, true, did)} onClose={() => setWindow('')} />}
      {menu && <RightMenu x={menu.x} y={menu.y} title={here.length === 1 ? drawing.parts.find((part) => part.id === here[0])?.label ?? '' : here.length ? `${here.length} pieces` : ''} list={menu.dim ? dimOff : short} onPick={run} onMore={() => { setMenu(null); setBar({}); }} onClose={closeMenu} />}
      {bar && <CommandBar all={listed} start={bar.start ? listed.find((one) => one.id === bar.start) : undefined} unit={unit} onRun={ran} onOrder={(order_) => { again.current = { order: order_ }; carryOut(kit, order_); }} onSay={onSay} onClose={done} />}
      {next && <NextKey first={next} all={listed} />}
      <input ref={opener} type="file" hidden accept=".dxf,.svg,.step,.stp,.stl,.qutlas" onChange={(event) => { const one = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (one) void bringIn(one); }} />
    </UnitContext.Provider>
  );
}

const strengthWords = ({ kg, where }: Holds) => `Holds about ${kg.toLocaleString('en-GB')}kg${where}${where.includes('arm') ? '' : ', spread evenly'}. Our estimate, not an engineer's check.`;

// The steel in it that can be cut from a list, so the team does not type it in again.
function linesIn(drawing: Drawing): CutLine[] {
  const steel = drawing.pieces.flatMap((piece) => (piece.line ? [piece.line as CutLine] : []));
  const { weld = 0, rivets = 0, holes = 0, wood = 0 } = drawing.charge ?? {};
  return steel.length && weld + rivets + holes + wood ? [...steel, { type: 'joining', weld, rivets, holes, wood, quantity: 1 }] : steel;
}

// The drawing goes to the team with the request, so nobody has to describe it twice.
function TeamForm({ edits, along, drawn, checks, link, said, signed, onSent, model, name, drawing, load, makeFiles, asked }: { edits?: Edits; along?: File[]; drawn: () => File; checks: string[]; link: string; said: string; signed: string; onSent: (reference: string) => void; model: Model; name: string; drawing: Drawing; load?: number; makeFiles: () => File[]; asked: string }) {
  const [extra, setExtra] = useState('');
  const [came, setCame] = useState<File[]>([]); // what the parts in it were opened from
  useEffect(() => { let gone = false; void filesFor(edits).then((all) => { if (!gone && all.length) setCame(all); }); return () => { gone = true; }; }, [edits]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the files follow the drawing
  const files = useMemo(() => [...makeFiles(), ...(filesIn(edits).some((id) => broughtOf(id)) ? [drawn()] : []), ...came, ...(along ?? [])].slice(0, 8), [drawing, name, load, came, along]);
  const route = { name: `${model.id === 'own' ? 'Own design' : model.name} to make`, prefix: 'QD', button: 'Send for price', done: 'We have your drawing.', next: 'We check it can be made, then reply within one working day with a price and a date.' };
  return (
    <section className="draw-team">
      <RequestForm route={route} problem="" files={files} lines={linesIn(drawing)} fields={{ Drawing: name, 'What they asked for': asked, 'Must hold': load ? `${load}kg` : '', 'Check before cutting': checks.join('\n'), 'Cut list': drawing.pieces.map((piece) => `${piece.quantity} x ${piece.label}: ${piece.size}`).join('\n'), Notes: extra, Comments: said, 'Approved by': signed, 'Open the drawing': link }} onSent={onSent}>
        <Field label="Anything else? Colour, load, fixing" optional><textarea rows={3} value={extra} onChange={(event) => setExtra(event.target.value)} /></Field>
      </RequestForm>
    </section>
  );
}

// What just happened, for a moment, over the drawing.
function Said({ words }: { words: string }) {
  const [on, setOn] = useState(true);
  useEffect(() => { const timer = window.setTimeout(() => setOn(false), Math.max(3500, words.length * 90)); return () => window.clearTimeout(timer); }, [words]);
  return on ? <p className="ws-said" role="status">{words}</p> : null;
}

const viewNames: Record<View, string> = { front: 'Front', side: 'Side', top: 'From above' };
function Sheet({ drawing, view }: { drawing: Drawing; view: View }) {
  const [w, h] = viewSize(drawing, view);
  const box = { x: 0, y: 0, w: 100, h: Math.min(100, Math.max(26, (h / w) * 76 + 14)) };
  return <figure className={view === 'front' ? 'is-front' : undefined}><Picture art={viewArt(drawing, view, box, view === 'front' ? 3.6 : 5)} box={box} label={`${viewNames[view]}, ${Math.round(w)} by ${Math.round(h)} millimetres`} /><figcaption>{viewNames[view]}</figcaption></figure>;
}

// One worked side of a block, with where everything on it goes.
function Worked({ item, on, name }: { item: FormItem; on: Side6; name: string }) {
  const { w, h } = sideSize(item.p, on);
  const box = { x: 0, y: 0, w: 100, h: Math.min(90, Math.max(34, (h / w) * 68 + 32)) };
  return <figure className="is-worked"><Picture art={sideArt(item, on, box, 3.2)} box={box} label={name} /><figcaption><strong>{name}</strong><ol>{sideRows(item, on).map((row, i) => <li key={i}>{row}</li>)}</ol></figcaption></figure>;
}

const shown = (param: Param, value: number) => (param.names ? param.names[param.choices!.indexOf(value)] : `${value}${param.unit ?? ''}`).toLowerCase();

function Size({ param, value, unit = param.unit, blank = false, onChange }: { param: Param; value: number; unit?: string; blank?: boolean; onChange: (value: number) => void }) {
  if (param.choices) return <Field label={param.label}><select value={value} onChange={(event) => onChange(Number(event.target.value))}>{param.choices.map((choice, index) => <option key={choice} value={choice}>{param.names ? param.names[index] : `${choice} mm`}</option>)}</select></Field>;
  return <Num label={param.label} unit={unit === 'mm' ? undefined : unit ?? ''} value={value} least={-1e6} most={1e6} step={param.step} blank={blank} onChange={onChange} />;
}
