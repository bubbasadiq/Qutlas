'use client';

import { useEffect, useRef, useState } from 'react';
import { carved, kernelReady, loadKernel } from '../lib/draw/kernel';
import { volumeOf } from '../lib/draw/forms';
import type { Drawing } from '../lib/draw/models';
import type { Result } from '../lib/draw/load';
import type { Loop } from '../lib/draw/shapes';
import { standing, type Solid } from '../lib/draw/solid';
import type { Vec } from '../lib/draw/vec';
import { along, caught, clear as wellSeen, spots, stepFor, type Box } from '../lib/draw/magnet';
import { twoFingers } from './fingers';
import { groundFor } from './ground';
import { dress, looksFor, smooth, warmed } from './looks';
import type * as Three from 'three';

export type Handle = { key: string; label: string; value: number; words?: string } | null; // words: shown instead of the number. Left to right, up, and front to back
export type Dot = { key: string; label: string; at: Vec; way?: Vec; from?: Vec; on?: boolean }; // from: the dot it is measured from, which it is kept clear of
export type Mark = { loops: Vec[][]; knob?: { at: Vec; U: Vec; V: Vec }; points?: Dot[] }; // points: dots to drag, one way only or any way. lines round what is being worked on, and a dot to drag it by along its side
export type Slice = { axis: 0 | 1 | 2; at: number }; // cut through across, up or front to back, at a share of the way along
export type Touch = { id: string | null; x: number; y: number; at?: Vec; out?: Vec }; // x, y: on screen. at and out: where on the piece, and which way that side looks, as the drawing measures
export type HandMode = 'move' | 'turn' | 'stretch';
export type Moved = { how: 'move'; by: Vec } | { how: 'turn'; turn: [Vec, Vec, Vec] } | { how: 'stretch'; by: Vec }; // turn: where the three directions of the drawing go
export type Swinging = { ids: string[]; at: Vec; axis: 0 | 1 | 2; deg: number };
export type Side3 = 'front' | 'back' | 'side' | 'left' | 'top' | 'under';
export type View3 = { zoom: (by: number) => void; fit: () => void; photo: () => string; orbit: (dx: number, dy: number) => void; face: (side: Side3 | 'corner', at?: 'now', then?: () => void) => void }; // orbit: in radians
type Look = { drawing: Drawing; shape: string; picked: string[]; apart: boolean; slice: Slice | null; kernel?: boolean; plain?: boolean; hand?: HandMode | null; basis?: [Vec, Vec, Vec] | null; swing?: Swinging[]; heat?: Record<string, number> | null; skin?: Result['skin']; grid?: boolean; mark?: Mark | null }; // mark: the side of a block being worked on. plain: colours only, no patterns. hand: how the chosen piece is moved by hand, along basis // kernel: here to cut shapes through bars
type Stage = { show: (look: Look) => void; hold: (axis: number, event: PointerEvent, value: number, change: (value: number) => void, done: () => void) => void; drag: (event: PointerEvent, dot: HTMLButtonElement, point: Dot, move: (by: Vec, done: boolean) => void) => void; along: (event: PointerEvent, move: (dx: number, dy: number, done: boolean) => void) => void; view: View3; stop: () => void };

// The thing in 3D. Drag it to turn it, pull a size to change it, tap a piece to see what it is.
// three.js is only fetched when this first appears. Until then, or where a device cannot show 3D, the drawn picture stays up.
const unplaced = { visibility: 'hidden' } as const; // until it has been put where it belongs, once
export default function Model3D({ mark, onKnob, onPoint, drawing, name, shape, picked, apart, slice, plain, hand, basis, swing, heat, skin, view3, handles, grid, away, words, onLook, onPick, onEdit, onMenu, onMoved, onPull, onPulled, children }: Look & {
  onPoint?: (key: string, by: Vec, done: boolean) => void;
  onKnob?: (dx: number, dy: number, done: boolean) => void; away?: boolean; words?: (mm: number) => string; onLook?: (round: number, down: number) => void; // away: kept ready behind the flat drawing. onLook: which way it is seen from, as it turns
  view3?: React.RefObject<View3 | null>; onEdit: (piece: string) => void; onMenu: (touch: Touch) => void; onMoved: (moved: Moved) => void;
  name: string; handles: Handle[]; onPick: (piece: string | null, more: boolean, touch?: Touch) => void; onPull: (key: string, value: number) => void; onPulled: () => void; children?: () => React.ReactNode; // children: what to show until 3D is there
}) {
  const holder = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const pills = useRef<(HTMLButtonElement | null)[]>([]);
  const knob = useRef<HTMLButtonElement | null>(null);
  const dots = useRef(new Map<string, HTMLButtonElement>());
  const told = useRef<Told>({ onPick, onEdit, onMenu, onMoved, words, onLook });
  const [ready, setReady] = useState(false);
  const [again, setAgain] = useState(0); // set up once more, after the device took its graphics memory back
  const [pulling, setPulling] = useState(-1);
  const [kernel, setKernel] = useState(kernelReady);
  const cuts = drawing.solids.some((solid) => solid.bites?.length || solid.ease || solid.less?.length || solid.more?.length || solid.only?.length);
  useEffect(() => { if (cuts && !kernel) void loadKernel().then(setKernel); }, [cuts, kernel]);
  useEffect(() => { told.current = { onPick, onEdit, onMenu, onMoved, words, onLook: away ? undefined : onLook }; });

  useEffect(() => {
    let gone = false;
    const element = holder.current!;
    let wait = 0;
    const lost = () => { setReady(false); if (again < 8) wait = window.setTimeout(() => setAgain(again + 1), 400); }; // phones do this when you look at another app
    element.addEventListener('webglcontextlost', lost, true);
    Promise.all([import('three'), import('three/examples/jsm/controls/OrbitControls.js'), import('three/examples/jsm/environments/RoomEnvironment.js'), import('three/examples/jsm/controls/TransformControls.js')])
      .then(([THREE, { OrbitControls }, { RoomEnvironment }, { TransformControls }]) => { if (!gone) { stage.current = setUp(THREE, OrbitControls, RoomEnvironment, element, () => pills.current, TransformControls, told, () => knob.current, () => dots.current); if (view3) view3.current = stage.current.view; setReady(true); } })
      .catch(() => {}); // no WebGL: the picture stays
    return () => { gone = true; window.clearTimeout(wait); element.removeEventListener('webglcontextlost', lost, true); stage.current?.stop(); stage.current = null; if (view3) view3.current = null; };
  }, [view3, again]);

  useEffect(() => { if (ready && !away) stage.current?.show({ drawing, shape, picked, apart, slice, kernel, plain, hand, basis, swing, heat, skin, grid, mark }); }, [ready, away, drawing, shape, picked, apart, slice, kernel, plain, hand, basis, swing, heat, skin, grid, mark]);

  return (
    <div className={pulling >= 0 ? 'draw-3d is-pulling' : 'draw-3d'}>
      <div ref={holder} className={ready ? 'draw-canvas is-ready' : 'draw-canvas'} role="img" aria-label={`${name} in 3D. Drag to turn it.`} />
      {!ready && children?.()}
      {ready && mark?.points?.map((point) => <button key={point.key} style={unplaced} type="button" className={point.way ? 'draw-dot is-grip' : point.on ? 'draw-dot is-on' : 'draw-dot'} aria-label={point.label} aria-pressed={point.way ? undefined : Boolean(point.on)} ref={(element) => { if (element) dots.current.set(point.key, element); else dots.current.delete(point.key); }}
        onPointerDown={(event) => { event.preventDefault(); event.stopPropagation(); event.currentTarget.focus({ preventScroll: true }); event.currentTarget.setPointerCapture(event.pointerId); stage.current?.drag(event.nativeEvent, event.currentTarget, point, (by, done) => onPoint?.(point.key, by, done)); }}
        onKeyDown={(event) => { const way = ({ ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0], PageUp: [0, 0, 1], PageDown: [0, 0, -1] } as Record<string, Vec>)[event.key]; if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPoint?.(point.key, [0, 0, 0], true); } else if (way) { event.preventDefault(); event.stopPropagation(); const n = (event.shiftKey ? 10 : 1) * (way[0] + way[1] + way[2]); onPoint?.(point.key, (point.way ?? way.map(Math.abs)).map((one) => one * n) as Vec, true); } }} />)}
      {ready && mark?.knob && <button type="button" style={unplaced} className="draw-knob" aria-label="Drag it along its side" ref={(element) => { knob.current = element; }}
        onPointerDown={(event) => { event.preventDefault(); event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId); stage.current?.along(event.nativeEvent, onKnob ?? (() => {})); }}
        onKeyDown={(event) => { const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[event.key]; if (by) { event.preventDefault(); event.stopPropagation(); const n = event.shiftKey ? 10 : 1; onKnob?.(by[0] * n, by[1] * n, true); } }} />}
      {ready && handles.map((handle, axis) => handle && (
        <button key={handle.key} ref={(element) => { pills.current[axis] = element; }} type="button" style={unplaced} className={pulling === axis ? 'draw-pull is-held' : 'draw-pull'} hidden={apart || Boolean(slice) || Boolean(hand)}
          aria-label={`${handle.label}, ${handle.value} millimetres. Drag to change, or use the arrow keys.`}
          onPointerDown={(event) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            setPulling(axis);
            stage.current?.hold(axis, event.nativeEvent, handle.value, (value) => onPull(handle.key, value), () => { setPulling(-1); onPulled(); });
          }}
          onKeyDown={(event) => { const way = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key]; if (way) { event.preventDefault(); onPull(handle.key, handle.value + way * 10); onPulled(); } }}>
          {handle.words ?? handle.value}
        </button>
      ))}
    </div>
  );
}

type Told = { onPick: (piece: string | null, more: boolean, touch?: Touch) => void; onEdit: (piece: string) => void; onMenu: (touch: Touch) => void; onMoved: (moved: Moved) => void; words?: (mm: number) => string; onLook?: (round: number, down: number) => void };
function setUp(THREE: typeof Three, OrbitControls: typeof import('three/examples/jsm/controls/OrbitControls.js').OrbitControls, Room: typeof import('three/examples/jsm/environments/RoomEnvironment.js').RoomEnvironment,
  element: HTMLDivElement, pills: () => (HTMLButtonElement | null)[], Gizmo: typeof import('three/examples/jsm/controls/TransformControls.js').TransformControls,
  told: React.RefObject<Told>, knob: () => HTMLButtonElement | null, dots: () => Map<string, HTMLButtonElement>): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  element.append(renderer.domElement);
  const scene = new THREE.Scene();
  const rooms = new THREE.PMREMGenerator(renderer);
  scene.environment = rooms.fromScene(new Room(), 0.04).texture;
  scene.environmentIntensity = 0.75;
  rooms.dispose();
  const sun = new THREE.DirectionalLight('#ffffff', 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 6;
  scene.add(sun, sun.target);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: '#1d1d1f', opacity: 0.13 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ground = groundFor(THREE);
  scene.add(ground.lines);
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 200000);
  camera.position.set(0.72, 0.5, 1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableZoom = false; // done by hand below, with the slide
  controls.enablePan = false;
  controls.enableDamping = false; // it goes exactly as far as the hand, and stops when the hand does
  const knife = new THREE.Plane();
  renderer.localClippingEnabled = true;
  // Where it is cut you see the inside of each piece, so that side is given one flat colour, like the hatching on a drawing.
  const inside = new THREE.MeshBasicMaterial({ color: '#3c45c4', side: THREE.BackSide, clippingPlanes: [knife] });
  const looks = looksFor(THREE);
  const edge = new THREE.LineBasicMaterial({ color: '#1d1d1f', transparent: true, opacity: 0.4 });
  const strong = new THREE.LineBasicMaterial({ color: '#3c45c4' }); // round what is chosen

  let model = new THREE.Group();
  scene.add(model);
  let box = new THREE.Box3();
  let radius = 1;
  let frame = 0;
  let last: Look | null = null;
  let held = false;
  let near = 1; // how much closer than all of it
  // Moving a piece by hand: three arrows, rings or blocks on the middle of what is chosen.
  const grip = new THREE.Object3D();
  const gizmo = new Gizmo(camera, renderer.domElement);
  gizmo.setColors('#d9472b', '#2b8f57', '#3a5bd0', '#3c45c4');
  gizmo.setSize(window.matchMedia('(pointer: coarse)').matches ? 1.15 : 0.85);
  const rest = new THREE.Matrix4(); // where the grip was when it was taken hold of
  const flip = (p: Three.Vector3): Vec => [p.x, p.y, -p.z];
  scene.add(gizmo.getHelper());
  let grabbed = false;
  gizmo.addEventListener('change', () => wake());
  gizmo.addEventListener('dragging-changed', ({ value }) => {
    controls.enabled = !value;
    if (value) { take(gizmo.mode === 'translate' ? goes() : []); return; }
    drop();
  });
  gizmo.addEventListener('objectChange', () => { if (gizmo.mode === 'translate') follow(); else if (gizmo.mode === 'rotate') swivel(); grip.updateMatrix(); place(); });

  // ---- the hand on a piece. The arrows and rings are three.js, how far it goes is ours: right under the hand, caught by what it passes.
  const hand = { x: 0, y: 0, free: false }; // where the pointer is, and whether Ctrl is held to go freely
  const seeHand = (event: PointerEvent) => { hand.x = event.clientX; hand.y = event.clientY; hand.free = event.ctrlKey || event.metaKey; };
  window.addEventListener('pointerdown', seeHand, true);
  window.addEventListener('pointermove', seeHand, true);
  let held_: { from: [number, number]; start: Three.Vector3; ways: number[]; box: Box; others: Box[]; full: number; true_: boolean; turned: number; last: number | null; places: Three.Vector3[] } | null = null;
  const tag = document.createElement('div');
  tag.className = 'draw-by';
  tag.hidden = true;
  element.append(tag);
  const lineUp = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#3c45c4', depthTest: false, transparent: true }));
  lineUp.renderOrder = 5;
  lineUp.raycast = () => {};
  scene.add(lineUp);
  // Where the piece in hand would match its twin.
  const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#3c45c4', depthTest: false, transparent: true }));
  ghost.renderOrder = 6;
  ghost.raycast = () => {};
  ghost.visible = false;
  scene.add(ghost);
  const asBox = (one: Three.Box3): Box => ({ lo: one.min.toArray() as Vec, hi: one.max.toArray() as Vec });
  const towards = (point: Three.Vector3) => camera.position.clone().sub(point).normalize();
  // The two directions you see best, for a piece dragged by itself.
  const facing = (): number[] => { const eye = towards(grip.position).toArray().map(Math.abs); const worst = eye.indexOf(Math.max(...eye)); return [0, 1, 2].filter((k) => k !== worst); };
  const goes = (): number[] => { const name = String(gizmo.axis ?? ''); return /^(X|Y|Z|XY|YZ|XZ)$/.test(name) ? [...name].map((one) => 'XYZ'.indexOf(one)) : facing(); };
  const seenAs = (point: Three.Vector3, ways: number[]): [number, number][] => { const o = onScreen(point.clone()); const bit = radius * 0.01; return ways.map((k) => { const p = onScreen(point.clone().addScaledVector(axes[k], bit)); return [(p[0] - o[0]) / bit, (p[1] - o[1]) / bit]; }); };
  const take = (ways: number[]) => {
    grabbed = true;
    grip.updateMatrix();
    rest.copy(grip.matrix);
    const boxes = new Map<string, Three.Box3>();
    for (const child of model.children) if (child instanceof THREE.Mesh && !child.userData.inside && !child.userData.fixed && !child.userData.warm) { const id = child.userData.piece as string; const own = boxes.get(id) ?? new THREE.Box3(); boxes.set(id, own.union(child.geometry.boundingBox as Three.Box3)); }
    const mine = new THREE.Box3();
    const others: Box[] = [];
    for (const [id, one] of boxes) if (last?.picked.includes(id)) mine.union(one); else if (others.length < 400) others.push(asBox(one));
    const full = element.clientHeight / 2 / Math.tan((camera.fov * Math.PI) / 360) / Math.max(1e-6, grip.position.distanceTo(camera.position));
    held_ = { from: [hand.x, hand.y], start: grip.position.clone(), ways, box: asBox(mine), others, full, true_: ways.length > 0 && wellSeen(seenAs(grip.position, ways), full * 0.35), turned: 0, last: null, places: (gizmo.mode === 'translate' ? spots(asBox(mine), others) : []).map((one) => new THREE.Vector3(...one)).filter((one) => ways.length > 1 || one.toArray().every((n, k) => ways.includes(k) || Math.abs(n) < 0.5)) };
  };
  const follow = () => {
    if (!held_) return;
    const { from, start, ways, box: mine, others, full, true_ } = held_;
    const seen = seenAs(start, ways);
    const by: [number, number] = [hand.x - from[0], hand.y - from[1]];
    let far = along(seen, by, full * 0.35);
    const at = (n: number[]) => ways.reduce((p, k, i) => p.addScaledVector(axes[k], n[i]), start.clone());
    // Things further away look smaller, so it is put right twice and ends up under the hand.
    if (true_) for (let i = 0; i < 2; i += 1) { const [o, p] = [onScreen(start.clone()), onScreen(at(far))]; const more = along(seenAs(at(far), ways), [o[0] + by[0] - p[0], o[1] + by[1] - p[1]], full * 0.35); far = far.map((n, k) => n + more[k]); }
    // Close on screen to where its twin says it belongs, it goes right in, whichever way that is.
    const o = onScreen(start.clone());
    const near_ = hand.free ? undefined : held_.places.map((one) => { const p = onScreen(start.clone().add(one)); return { one, off: Math.hypot(p[0] - o[0] - by[0], p[1] - o[1] - by[1]) }; }).sort((a, b) => a.off - b.off)[0];
    const home = near_ && near_.off < 28 ? near_.one : null;
    ghost.visible = Boolean(near_);
    if (near_) { ghost.scale.set(...(mine.hi.map((n, k) => n - mine.lo[k]) as Vec)); ghost.position.set(...(mine.lo.map((n, k) => (n + mine.hi[k]) / 2) as Vec)).add(near_.one).add(model.position); ghost.material.opacity = home ? 1 : 0.4; }
    if (home) { lineUp.visible = false; grip.position.copy(start).add(home); tell(''); return; }
    const most = radius * 8;
    const lines: number[] = [];
    far = far.map((n, i) => {
      n = Math.max(-most, Math.min(most, n));
      if (hand.free) return Math.round(n);
      const axis = ways[i] as 0 | 1 | 2;
      const looks_ = Math.max(Math.hypot(...seen[i]), full * 0.35);
      const got = caught(mine, axis, n, others, 7 / looks_, stepFor(looks_));
      if (got.on && got.to !== undefined) {
        const [a, b] = [0, 1, 2].filter((k) => k !== axis);
        const off = (k: number) => { const w = ways.indexOf(k); return k === axis ? got.by : w < 0 ? 0 : far[w]; };
        const [la, ha, lb, hb] = [Math.min(mine.lo[a] + off(a), got.on.lo[a]), Math.max(mine.hi[a] + off(a), got.on.hi[a]), Math.min(mine.lo[b] + off(b), got.on.lo[b]), Math.max(mine.hi[b] + off(b), got.on.hi[b])];
        const p = (u: number, v: number) => { const spot_ = [0, 0, 0]; spot_[axis] = got.to!; spot_[a] = u; spot_[b] = v; return spot_; };
        lines.push(...p(la, lb), ...p(ha, lb), ...p(ha, lb), ...p(ha, hb), ...p(ha, hb), ...p(la, hb), ...p(la, hb), ...p(la, lb));
      }
      return got.by;
    });
    lineUp.geometry.dispose();
    lineUp.geometry = new THREE.BufferGeometry();
    lineUp.geometry.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    lineUp.position.copy(model.position);
    lineUp.visible = lines.length > 0;
    grip.position.copy(at(far));
    tell(far.map((n, i) => told.current.words?.(ways[i] === 2 ? -n : n) ?? String(Math.round(n))).join(', '));
  };
  // A ring turns as if the hand held its edge. One seen from its side has no edge to hold, so three.js turns that.
  const swivel = () => {
    const which = 'XYZ'.indexOf(String(gizmo.axis));
    if (!held_ || which < 0 || String(gizmo.axis).length !== 1) { tell(''); return; }
    const axis = axes[which];
    if (Math.abs(towards(held_.start).dot(axis)) > 0.2) {
      const angle = (x: number, y: number) => {
        const area = element.getBoundingClientRect();
        ray.setFromCamera(new THREE.Vector2(((x - area.left) / area.width) * 2 - 1, 1 - ((y - area.top) / area.height) * 2), camera);
        const hit = ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(axis, held_!.start), new THREE.Vector3());
        if (!hit) return null;
        const out = hit.sub(held_!.start);
        return Math.atan2(out.dot(axes[(which + 2) % 3]), out.dot(axes[(which + 1) % 3]));
      };
      held_.last ??= angle(...held_.from);
      const now = angle(hand.x, hand.y);
      if (now === null || held_.last === null) return;
      held_.turned += Math.atan2(Math.sin(now - held_.last), Math.cos(now - held_.last));
      held_.last = now;
      const step = hand.free ? Math.PI / 180 : Math.PI / 36;
      const by = Math.round(held_.turned / step) * step;
      grip.quaternion.setFromAxisAngle(axis, by).multiply(new THREE.Quaternion().setFromRotationMatrix(rest));
    }
    const by = grip.quaternion.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(rest).invert());
    tell(`${Math.round((2 * Math.atan2(Math.abs(new THREE.Vector3(by.x, by.y, by.z).dot(axis)), Math.abs(by.w)) * 180) / Math.PI)}\u00b0`);
  };
  const tell = (words: string) => { tag.hidden = !words; tag.textContent = words; const area = element.getBoundingClientRect(); tag.style.transform = `translate(${Math.min(area.width - 60, Math.max(60, hand.x - area.left))}px, ${Math.max(34, hand.y - area.top - 34)}px) translate(-50%, -100%)`; };
  const drop = () => {
    tag.hidden = true;
    lineUp.visible = false;
    ghost.visible = false;
    held_ = null;
    grip.updateMatrix();
    const by = grip.matrix.clone().multiply(rest.clone().invert());
    if (gizmo.mode === 'translate') { const d = grip.position.clone().sub(new THREE.Vector3().setFromMatrixPosition(rest)); if (d.length() > 0.05) told.current.onMoved({ how: 'move', by: flip(d) }); }
    else if (gizmo.mode === 'rotate') { const m = new THREE.Matrix4().extractRotation(by); told.current.onMoved({ how: 'turn', turn: [[1, 0, 0], [0, 1, 0], [0, 0, -1]].map(([x, y, z]) => flip(new THREE.Vector3(x, y, z).applyMatrix4(m))) as [Vec, Vec, Vec] }); }
    else told.current.onMoved({ how: 'stretch', by: grip.scale.toArray() as Vec });
    grip.scale.set(1, 1, 1);
    window.setTimeout(() => { grabbed = false; grips(); place(); wake(); }, 0);
  };
  let spread = 0; // 0 together, 1 taken apart
  const home = new THREE.Vector3(); // where the model should settle
  let distance = 1;
  const quick = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const toolbar = () => Math.min(0.2, 64 / (element.clientHeight || 1)); // the share of the height that the buttons along the bottom cover
  const farEnough = () => {
    const half = Math.min((camera.fov * Math.PI) / 360, Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect));
    return (radius / Math.sin(half)) * (last?.apart ? 1.45 : 1.12) / near / (1 - toolbar());
  };
  // Slid sideways or up by hand, as a share of the screen's height. Only the picture moves, so everything else about the view stays true.
  let [slidX, slidY] = [0, 0];
  const slideTo = (x: number, y: number) => { const most = Math.max(0.9, near * 0.9); [slidX, slidY] = [x, y].map((n) => Math.max(-most, Math.min(most, n))); const [w, h] = [element.clientWidth || 1, element.clientHeight || 1]; camera.setViewOffset(w, h, -slidX * h, (toolbar() / 2 - slidY) * h, w, h); wake(); };
  const fit = () => {
    const width = element.clientWidth || 1;
    const height = element.clientHeight || 1;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    slideTo(slidX, slidY);
    distance = farEnough();
  };
  // Turning by the little cube, and gliding round to look straight at a side.
  const turn = new THREE.Spherical();
  let aim: { theta: number; phi: number; then?: () => void } | null = null;
  const lookFrom = (theta: number, phi: number) => { turn.setFromVector3(camera.position); turn.theta = theta; turn.phi = Math.max(0.001, Math.min(Math.PI - 0.001, phi)); camera.position.setFromSpherical(turn); camera.lookAt(0, 0, 0); };
  const glide = () => {
    if (!aim) return false;
    turn.setFromVector3(camera.position);
    const round = Math.atan2(Math.sin(aim.theta - turn.theta), Math.cos(aim.theta - turn.theta));
    const down_ = aim.phi - turn.phi;
    if (quick || Math.abs(round) + Math.abs(down_) < 0.006) { const { theta, phi, then } = aim; aim = null; lookFrom(theta, phi); then?.(); return false; }
    lookFrom(turn.theta + round * 0.24, turn.phi + down_ * 0.24);
    return true;
  };
  const gripAt = new THREE.Vector3(); // the middle of what is chosen, as the drawing measures
  const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };
  const centre = new THREE.Vector3();
  const spot = new THREE.Vector3();

  const tick = () => {
    frame = 0;
    let moving = controls.update();
    if (aim) moving = glide() || moving;
    if (!held && !grabbed) { // ease back to the middle once a size is let go
      const pace = quick ? 1 : 0.18;
      const want = last?.apart ? 1 : 0;
      model.position.lerp(home, pace);
      camera.position.setLength(camera.position.length() + (distance - camera.position.length()) * pace);
      spread += (want - spread) * pace;
      if (Math.abs(want - spread) < 0.002) spread = want;
      if (model.position.distanceTo(home) > radius * 0.001 || Math.abs(camera.position.length() - distance) > radius * 0.002 || spread !== want) moving = true;
    }
    for (const child of model.children) if (child.userData.middle && child.matrixAutoUpdate) child.position.copy(child.userData.middle as Three.Vector3).sub(box.getCenter(centre)).multiplyScalar(spread * 0.55);
    floor.position.set(0, model.position.y + box.min.y - radius * 0.002, 0);
    floor.visible = spread < 0.5 && !last?.slice;
    ground.lines.visible = Boolean(last?.grid);
    if (last?.grid) { box.getCenter(centre); ground.lay(radius, centre.x, centre.z); ground.lines.position.set(model.position.x, model.position.y + box.min.y - radius * 0.003, model.position.z); }
    if (!grabbed && grip.parent) grip.position.copy(gripAt).add(model.position);
    if (last?.slice) { // the knife moves with the model
      const { axis, at } = last.slice;
      const way = axes[axis].clone().negate();
      const from = box.min.getComponent(axis) + (box.max.getComponent(axis) - box.min.getComponent(axis)) * at + model.position.getComponent(axis);
      knife.set(way, from);
    }
    renderer.render(scene, camera);
    placePills();
    lines.position.copy(model.position);
    lines.visible = Boolean(last?.mark?.loops.length) && spread < 0.01;
    for (const point of last?.mark?.points ?? []) { const one = dots().get(point.key); if (one) { const [x, y] = clearOf(point); one.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`; one.style.visibility = ''; } }
    const dot = knob();
    if (dot && last?.mark?.knob) { const [x, y] = onScreen(knobAt(last.mark.knob.at)); dot.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`; dot.style.visibility = ''; }
    turn.setFromVector3(camera.position);
    told.current.onLook?.(turn.theta, turn.phi);
    if (moving) wake();
  };
  controls.addEventListener('change', wake);
  const watch = new ResizeObserver(() => { fit(); wake(); });
  watch.observe(element);

  // Each size sits just off the face it moves.
  const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  const faceOf = (axis: number) => { box.getCenter(spot); spot.setComponent(axis, box.max.getComponent(axis) + radius * 0.1); return spot.add(model.position); };
  const onScreen = (point: Three.Vector3) => { point.project(camera); return [((point.x + 1) / 2) * element.clientWidth, ((1 - point.y) / 2) * element.clientHeight]; };
  const perStep = (axis: number) => { // how far 1mm moves on screen
    const from = onScreen(faceOf(axis).clone());
    const to = onScreen(faceOf(axis).clone().addScaledVector(axes[axis], radius * 0.05));
    return [(to[0] - from[0]) / (radius * 0.05), (to[1] - from[1]) / (radius * 0.05)];
  };
  // Round the side or the hole being worked on.
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#3c45c4', depthTest: false, transparent: true }));
  lines.renderOrder = 4;
  lines.raycast = () => {};
  scene.add(lines);
  let marked: Mark | null | undefined;
  const markOut = (mark: Mark | null | undefined) => {
    if (mark === marked) return;
    marked = mark;
    lines.geometry.dispose();
    lines.geometry = new THREE.BufferGeometry();
    lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute((mark?.loops ?? []).flatMap((loop) => loop.flatMap((p, i) => { const q = loop[(i + 1) % loop.length]; return [p[0], p[1], -p[2], q[0], q[1], -q[2]]; })), 3));
  };
  const clearOf = (point: Dot): number[] => {
    const at = onScreen(knobAt(point.at));
    if (!point.from) return at;
    const mid = onScreen(knobAt(point.from));
    const [dx, dy] = [at[0] - mid[0], at[1] - mid[1]];
    const far = Math.hypot(dx, dy);
    return far >= 30 || far < 0.5 ? at : [mid[0] + (dx / far) * 30, mid[1] + (dy / far) * 30];
  };
  const knobAt = ([x, y, z]: Vec) => new THREE.Vector3(x, y, -z).add(model.position);
  // On a piece of its own the sizes sit just outside it, so its sides are free to touch.
  const outside = (at: number[], way: number[], pill: HTMLElement) => {
    const far = Math.hypot(way[0], way[1]) || 1, u = way[0] / far, v = way[1] / far;
    let most = 0;
    for (let i = 0; i < 8; i++) {
      const [x, y] = onScreen(new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).add(model.position));
      most = Math.max(most, (x - at[0]) * u + (y - at[1]) * v);
    }
    const by = most + 10 + (pill.offsetWidth / 2) * Math.abs(u) + (pill.offsetHeight / 2) * Math.abs(v);
    return [at[0] + u * by, at[1] + v * by];
  };
  const placePills = () => pills().forEach((pill, axis) => {
    if (!pill) return;
    const [dx, dy] = perStep(axis);
    const face = onScreen(faceOf(axis).clone());
    const [x, y] = last?.drawing.parts.length === 1 ? outside(face, [dx, dy], pill) : face;
    const w = pill.offsetWidth / 2 + 6;
    pill.style.transform = `translate(${Math.min(element.clientWidth - w, Math.max(w, x))}px, ${Math.min(element.clientHeight - 24, Math.max(24, y))}px) translate(-50%, -50%)`;
    const angle = Math.atan2(dy, dx);
    pill.style.setProperty('--turn', `${angle}rad`);
    pill.style.setProperty('--off', `${Math.min(pill.offsetWidth / 2 / (Math.abs(Math.cos(angle)) || 0.01), pill.offsetHeight / 2 / (Math.abs(Math.sin(angle)) || 0.01)) + 9}px`);
    pill.style.visibility = Math.hypot(dx, dy) * radius < element.clientHeight * 0.06 ? 'hidden' : '';
  });

  const ray = new THREE.Raycaster();
  let down = [0, 0];
  let hold = 0;
  const fingers = new Map<number, [number, number]>();
  let pinch: { gap: number; near: number; x: number; y: number; slid: [number, number] } | null = null;
  const menuAt = (event: { clientX: number; clientY: number }) => { const hit = hitAt(event); const out = hit?.face?.normal.clone().transformDirection(hit.object.matrixWorld); const p = hit?.point.clone().sub(model.position); told.current.onMenu({ id: (hit?.object.userData.piece as string | undefined) ?? null, x: event.clientX, y: event.clientY, ...(p && out ? { at: flip(p), out: flip(out) } : {}) }); };
  // A chosen piece can be dragged by itself, as well as by its arrows. Shift and drag, or the middle button, slides the whole view.
  let dragging: { id: number; on: boolean } | null = null;
  let sliding: { id: number; x: number; y: number; slid: [number, number] } | null = null;
  // Thin boards are hard to land on, so a near miss counts.
  const holds = ({ clientX: x, clientY: y, pointerType }: PointerEvent) => { const r = pointerType === 'mouse' ? 6 : 12; return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => last?.picked.includes(hitAt({ clientX: x + a, clientY: y + b })?.object.userData.piece as string)); };
  const press = (event: PointerEvent) => {
    down = [event.clientX, event.clientY];
    window.clearTimeout(hold);
    aim = null;
    if (gizmo.dragging) return;
    if (dragging) { if (dragging.on) { grip.position.setFromMatrixPosition(rest); drop(); } dragging = null; } // a second finger: put back, and go closer instead
    if (event.pointerType === 'mouse' && (event.button === 1 || (event.button === 0 && event.shiftKey))) { event.preventDefault(); sliding = { id: event.pointerId, x: event.clientX, y: event.clientY, slid: [slidX, slidY] }; controls.enabled = false; return; }
    if (event.button === 0 && !fingers.size && last?.hand === 'move' && grip.parent && !gizmo.axis && !event.ctrlKey && !event.metaKey && holds(event)) { dragging = { id: event.pointerId, on: false }; controls.enabled = false; }
    if (event.pointerType !== 'mouse') {
      fingers.set(event.pointerId, down as [number, number]);
      if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = { gap: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, near, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, slid: [slidX, slidY] }; controls.enabled = false; } else hold = window.setTimeout(() => { hold = -1; menuAt(event); }, 520); // a finger held still is a right click
    }
  };
  const slide = (event: PointerEvent) => {
    if (sliding?.id === event.pointerId) { const h = element.clientHeight || 1; slideTo(sliding.slid[0] + (event.clientX - sliding.x) / h, sliding.slid[1] + (event.clientY - sliding.y) / h); return; }
    if (dragging?.id === event.pointerId) {
      if (!dragging.on) { if (Math.hypot(event.clientX - down[0], event.clientY - down[1]) < 5) return; window.clearTimeout(hold); dragging.on = true; const now = [hand.x, hand.y]; [hand.x, hand.y] = down; take(facing()); [hand.x, hand.y] = now; }
      follow(); grip.updateMatrix(); place(); wake();
      return;
    }
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, [event.clientX, event.clientY]);
    if (Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 8) { window.clearTimeout(hold); }
    if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()]; const by = Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.gap; closer(pinch.near * by); const h = element.clientHeight || 1; slideTo(pinch.slid[0] + ((a[0] + b[0]) / 2 - pinch.x) / h, pinch.slid[1] + ((a[1] + b[1]) / 2 - pinch.y) / h); }
  };
  const lift = (event: PointerEvent) => { if (dragging?.id === event.pointerId) { if (dragging.on) drop(); dragging = null; controls.enabled = true; } if (sliding?.id === event.pointerId) { sliding = null; controls.enabled = true; } fingers.delete(event.pointerId); if (fingers.size < 2) pinch = null; if (!fingers.size) controls.enabled = true; window.clearTimeout(hold); };
  const closer = (to: number) => { near = Math.min(12, Math.max(0.4, to)); distance = farEnough(); wake(); };
  const right = (event: MouseEvent) => { event.preventDefault(); if (hold !== -1) menuAt(event); };
  const twice = (event: MouseEvent) => { const id = hitAt(event)?.object.userData.piece as string | undefined; if (id) told.current.onEdit(id); };
  const tap = (event: PointerEvent) => {
    lift(event);
    if (hold === -1 || event.button === 2 || grabbed || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 6) return;
    const hit = hitAt(event);
    const out = hit?.face?.normal.clone().transformDirection(hit.object.matrixWorld);
    const p = hit?.point.clone().sub(model.position);
    let id = (hit?.object.userData.piece as string | undefined) ?? null;
    // Tapped again on the same spot, it takes the piece behind.
    const again = tapped && Math.hypot(tapped.x - event.clientX, tapped.y - event.clientY) < 8 && event.timeStamp - tapped.t > 380;
    tapped = { x: event.clientX, y: event.clientY, t: event.timeStamp };
    const now = last?.picked.length === 1 ? last.picked[0] : null;
    if (again && now && id && !event.shiftKey) { const under = [...new Set(hitsAt(event).map((one) => one.object.userData.piece as string))]; const i = under.indexOf(now); if (i >= 0 && under.length > 1) { id = under[(i + 1) % under.length]; told.current.onPick(id, false, { id, x: event.clientX, y: event.clientY }); return; } }
    told.current.onPick(id, event.shiftKey || event.ctrlKey || event.metaKey, { id, x: event.clientX, y: event.clientY, ...(p && out && spread < 0.01 ? { at: flip(p), out: flip(out) } : {}) });
  };
  let tapped: { x: number; y: number; t: number } | null = null;
  const hitAt = (event: { clientX: number; clientY: number }) => hitsAt(event)[0];
  const hitsAt = (event: { clientX: number; clientY: number }) => {
    const area = element.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((event.clientX - area.left) / area.width) * 2 - 1, 1 - ((event.clientY - area.top) / area.height) * 2), camera);
    return ray.intersectObjects(model.children.filter((child) => child instanceof THREE.Mesh && !child.userData.inside), false).filter((one) => !last?.slice || knife.distanceToPoint(one.point) >= 0);
  };
  renderer.domElement.addEventListener('pointerdown', press);
  renderer.domElement.addEventListener('pointerup', tap);
  renderer.domElement.addEventListener('pointermove', slide);
  renderer.domElement.addEventListener('pointercancel', lift);
  renderer.domElement.addEventListener('contextmenu', right);
  renderer.domElement.addEventListener('dblclick', twice);
  const letGo = twoFingers(renderer.domElement, (dx, dy) => { const h = element.clientHeight || 1; slideTo(slidX - dx / h, slidY - dy / h); }, (by) => closer(near * by));

  const warm = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  let warmOf: Look['skin'];
  const clear = () => { model.traverse((child) => { if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) child.geometry.dispose(); }); scene.remove(model); };

  // Pieces swung on their hinges, or following the hand, stand somewhere other than where they were drawn.
  const place = () => {
    if (!last) return;
    const moving = grabbed ? grip.matrix.clone().multiply(rest.clone().invert()) : null;
    if (moving) { const off = new THREE.Matrix4().makeTranslation(model.position); moving.multiply(off).premultiply(off.clone().invert()); }
    for (const child of model.children) {
      if (child.userData.fixed) { child.visible = !moving && !last.apart && !last.swing?.some((one) => one.deg); continue; }
      const id = child.userData.piece as string | undefined;
      const swing = last.swing?.find((one) => one.deg && id && one.ids.includes(id));
      const go = moving && id && last.picked.includes(id) ? moving : null;
      child.matrixAutoUpdate = !swing && !go;
      if (swing) { const [x, y, z] = swing.at; const by = (swing.deg * Math.PI) / 180; const turn = [new THREE.Matrix4().makeRotationX(-by), new THREE.Matrix4().makeRotationY(-by), new THREE.Matrix4().makeRotationZ(by)][swing.axis]; child.matrix.makeTranslation(x, y, -z).multiply(turn).multiply(new THREE.Matrix4().makeTranslation(-x, -y, z)); child.matrixWorldNeedsUpdate = true; }
      else if (go) { child.matrix.copy(go); child.matrixWorldNeedsUpdate = true; }
    }
  };
  const grips = () => {
    if (!last?.hand || !last.picked.length || last.apart) { gizmo.detach(); if (grip.parent) scene.remove(grip); return; }
    if (grabbed) return;
    const around = new THREE.Box3();
    for (const child of model.children) if (child instanceof THREE.Mesh && !child.userData.inside && last.picked.includes(child.userData.piece as string)) around.union((child.geometry.boundingBox as Three.Box3).clone());
    if (around.isEmpty()) { gizmo.detach(); return; }
    scene.add(grip);
    around.getCenter(gripAt);
    grip.position.copy(gripAt).add(model.position);
    grip.quaternion.identity();
    if (last.hand === 'stretch' && last.basis) { const [x, y, z] = last.basis.map(([a, b, c]) => new THREE.Vector3(a, b, -c).normalize()); if (x.clone().cross(y).dot(z) < 0) z.negate(); grip.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
    gizmo.setMode(({ move: 'translate', turn: 'rotate', stretch: 'scale' } as const)[last.hand]);
    gizmo.setTranslationSnap(1);
    gizmo.setRotationSnap(Math.PI / 36);
    gizmo.setSpace(last.hand === 'stretch' ? 'local' : 'world');
    gizmo.attach(grip);
  };
  const view: View3 = {
    zoom: (by) => closer(near * by), fit: () => { box.getCenter(home).negate(); radius = box.getSize(new THREE.Vector3()).length() / 2 || 1; slideTo(0, 0); closer(1); },
    orbit: (dx, dy) => { aim = null; turn.setFromVector3(camera.position); lookFrom(turn.theta - dx, turn.phi - dy); wake(); },
    face: (side, now, then) => { const [theta, phi] = { front: [0, 0.5], back: [Math.PI, 0.5], side: [Math.PI / 2, 0.5], left: [-Math.PI / 2, 0.5], top: [0, 0], under: [0, 1], corner: [0.624, 0.376] }[side]; if (now) { aim = null; lookFrom(theta, phi * Math.PI); then?.(); } else aim = { theta, phi: phi * Math.PI, then }; wake(); },
    // A picture big enough to print, on white, without the handles.
    photo: () => {
      const size = renderer.getSize(new THREE.Vector2());
      const ratio = renderer.getPixelRatio();
      const helper = gizmo.getHelper();
      const seen = helper.visible;
      helper.visible = false;
      const was = camera.aspect;
      scene.background = new THREE.Color('#ffffff');
      renderer.setPixelRatio(1);
      const wide = Math.min(2800, renderer.capabilities.maxTextureSize);
      renderer.setSize(wide, Math.round(wide * 0.7), false);
      const tall = Math.round(wide * 0.7);
      ground.lines.visible = false;
      camera.aspect = 1 / 0.7;
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
      // Close in on the thing itself, and put it in the middle.
      const edges = new THREE.Box2();
      const corner = new THREE.Vector3();
      model.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      for (const child of model.children) if (child instanceof THREE.Mesh && !child.userData.inside) { const { min, max } = child.geometry.boundingBox as Three.Box3; for (let i = 0; i < 8; i += 1) { corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(child.matrixWorld).project(camera); edges.expandByPoint(new THREE.Vector2(corner.x, corner.y)); } }
      const zoom = 1.76 / Math.max(edges.max.x - edges.min.x, edges.max.y - edges.min.y, 0.1);
      camera.zoom = zoom;
      camera.setViewOffset(wide, tall, ((edges.min.x + edges.max.x) / 4) * zoom * wide, (-(edges.min.y + edges.max.y) / 4) * zoom * tall, wide, tall);
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL('image/png');
      scene.background = null;
      helper.visible = seen;
      renderer.setPixelRatio(ratio);
      renderer.setSize(size.x, size.y);
      camera.aspect = was;
      camera.zoom = 1;
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
      slideTo(slidX, slidY);
      wake();
      return url;
    },
  };

  return {
    view,
    show(look) {
      const same = last?.drawing === look.drawing && last.plain === look.plain && (last.kernel === look.kernel || !look.drawing.solids.some((solid) => solid.bites || solid.ease || solid.less || solid.more || solid.only));
      const first = !last || last.shape !== look.shape;
      const anchor = box.min.clone().add(model.position); // while a size is pulled, the far corner stays still
      const before = model.position.clone();
      last = look;
      if (!same) {
        clear();
        model = new THREE.Group();
        for (const solid of look.drawing.solids) {
          const shape = solid.fine ? shapeOf(THREE, solid) : smooth(THREE, dress(THREE, shapeOf(THREE, solid), solid));
          shape.computeBoundingBox();
          const mesh = new THREE.Mesh(shape, looks.of(solid, false, Boolean(look.plain)));
          mesh.castShadow = solid.material !== 'glass' && solid.material !== 'acrylic';
          mesh.receiveShadow = true;
          mesh.userData = { piece: solid.part ?? solid.piece, solid, middle: solid.seam ? null : shape.boundingBox!.getCenter(new THREE.Vector3()) };
          model.add(mesh);
          const core = new THREE.Mesh(shape, inside);
          core.userData = { inside: true, piece: mesh.userData.piece, middle: mesh.userData.middle };
          core.visible = false;
          model.add(core);
          if (!solid.seam && !solid.fine) { const lines = new THREE.LineSegments(new THREE.EdgesGeometry(shape, 30), edge); lines.userData = { piece: mesh.userData.piece, middle: mesh.userData.middle }; model.add(lines); }
        }
        // Welds, bolts and pins. They cannot be chosen, and step aside when it is taken apart.
        for (const solid of look.drawing.fixed ?? []) { const mesh = new THREE.Mesh(shapeOf(THREE, solid), looks.of(solid, false, Boolean(look.plain))); mesh.userData = { solid, fixed: true }; mesh.raycast = () => {}; model.add(mesh); }
        box = new THREE.Box3().setFromObject(model);
        // It stays where it is on screen while you work, and is only brought back to the middle once it has clearly outgrown the view.
        const size = box.getSize(new THREE.Vector3()).length() / 2 || 1;
        const off = box.getCenter(new THREE.Vector3()).add(before);
        const still = !first && !held && off.length() < radius * 0.4 && size < radius * 1.3 && size > radius * 0.7;
        if (held) model.position.copy(anchor).sub(box.min); else model.position.copy(before);
        if (still) home.copy(before);
        else {
          box.getCenter(home).negate();
          if (!held) radius = size;
          if (first) model.position.copy(home);
        }
        scene.add(model);
        const reach = radius * 1.6;
        floor.scale.set(radius * 12, radius * 12, 1);
        sun.position.set(radius * 1.1, radius * 3, radius * 1.4);
        Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: radius * 0.1, far: radius * 8 });
        sun.shadow.camera.updateProjectionMatrix();
        sun.shadow.normalBias = radius * 0.004;
        camera.near = radius / 20;
        camera.far = radius * 60;
      }
      const lit = (id: string) => !look.mark && look.picked.includes(id); // a block being worked on keeps its own colour, and only the side in hand is marked
      for (const child of model.children) if (child instanceof THREE.Mesh && !child.userData.inside) looks.of(child.userData.solid as Solid, lit(child.userData.piece as string), Boolean(look.plain)); // made before the knife is set on them
      // Coloured by how hard each piece works, once a load is on it.
      const warmth = (child: Three.Object3D) => (look.heat ? looks.heat(look.heat[child.userData.fixed ? `joint:${(child.userData.solid as Solid).joint}` : child.userData.piece as string] ?? null) : null);
      for (const child of model.children) if (look.heat && child instanceof THREE.Mesh && !child.userData.inside) warmth(child);
      // A plate has its colours laid over it, as they change from place to place.
      if (!same || warmOf !== look.skin) {
        for (const child of model.children.filter((one) => one.userData.warm)) { model.remove(child); (child as Three.Mesh).geometry.dispose(); }
        warmOf = look.skin;
        const wholes = new Map<string, { at: number[]; use: number[] }>();
        for (const { id, at, use } of look.skin ?? []) { const one = wholes.get(id) ?? { at: [], use: [] }; for (const n of at) one.at.push(n); for (const n of use) one.use.push(n); wholes.set(id, one); }
        for (const child of [...model.children]) { const one = wholes.get(child.userData.piece as string); if (!one || !(child instanceof THREE.Mesh) || child.userData.inside) continue; const over = new THREE.Mesh(warmed(THREE, child.geometry, one.at, one.use), warm); over.userData = { warm: true, solid: child.userData.solid, piece: child.userData.piece, middle: child.userData.middle }; over.raycast = () => {}; model.add(over); }
      }
      const planes = look.slice ? [knife] : null;
      for (const one of [...looks.all(), edge, strong]) if ((one.clippingPlanes?.length ?? 0) !== (planes?.length ?? 0)) { one.clippingPlanes = planes; one.needsUpdate = true; }
      for (const child of model.children) if (child.userData.warm) continue; else if (child.userData.inside) child.visible = Boolean(look.slice); else if (child instanceof THREE.Mesh) child.material = warmth(child) ?? looks.of(child.userData.solid as Solid, lit(child.userData.piece as string), Boolean(look.plain)); else if (child instanceof THREE.LineSegments) child.material = lit(child.userData.piece as string) ? strong : edge;
      markOut(look.mark);
      place();
      grips();
      if (!held) { fit(); if (first) camera.position.setLength(distance); }
      controls.update();
      wake();
    },
    // A dot that goes one way follows the hand along that line. One that goes any way slides on whichever upright, level or side plane faces us most.
    drag(event, dot, point, move) {
      const at = knobAt(point.at);
      const seen = camera.position.clone().sub(at).normalize();
      const line = point.way && new THREE.Vector3(point.way[0], point.way[1], -point.way[2]).normalize();
      const face = line ? seen.clone().addScaledVector(line, -seen.dot(line)).normalize() : new THREE.Vector3().setComponent([0, 1, 2].reduce((best, k) => (Math.abs(seen.getComponent(k)) > Math.abs(seen.getComponent(best)) ? k : best), 0), 1);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(face, at);
      const area = element.getBoundingClientRect();
      const [ox, oy] = onScreen(at.clone());
      const grab = [event.clientX - area.left - ox, event.clientY - area.top - oy]; // where the hand is from the real place, however far out the dot is shown
      let by: Vec = [0, 0, 0];
      const go = (next: PointerEvent) => {
        if (Math.hypot(next.clientX - event.clientX, next.clientY - event.clientY) < 3 && !by.some(Boolean)) return;
        ray.setFromCamera(new THREE.Vector2(((next.clientX - area.left - grab[0]) / area.width) * 2 - 1, 1 - ((next.clientY - area.top - grab[1]) / area.height) * 2), camera);
        const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
        if (!hit) return;
        hit.sub(at);
        if (line) hit.copy(line.clone().multiplyScalar(hit.dot(line)));
        by = [hit.x, hit.y, -hit.z];
        move(by, false);
      };
      const end = () => { dot.removeEventListener('pointermove', go); dot.removeEventListener('pointerup', end); dot.removeEventListener('pointercancel', end); move(by, true); };
      dot.addEventListener('pointermove', go);
      dot.addEventListener('pointerup', end);
      dot.addEventListener('pointercancel', end);
    },
    // Along the side it is on: where the line of sight meets that side is where it goes.
    along(event, move) {
      const it = last?.mark?.knob;
      const dot = knob();
      if (!it || !dot) return;
      const [at, U, V] = [knobAt(it.at), ...[it.U, it.V].map(([x, y, z]) => new THREE.Vector3(x, y, -z).normalize())];
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(U.clone().cross(V), at);
      const area = element.getBoundingClientRect();
      const [ox, oy] = onScreen(at.clone());
      const grab = [event.clientX - area.left - ox, event.clientY - area.top - oy];
      const edgeOn = Math.abs(camera.position.clone().sub(at).normalize().dot(plane.normal)) < 0.12; // seen from its edge there is nowhere to drag it to
      let [dx, dy] = [0, 0];
      const go = (next: PointerEvent) => {
        if (edgeOn) return;
        ray.setFromCamera(new THREE.Vector2(((next.clientX - area.left - grab[0]) / area.width) * 2 - 1, 1 - ((next.clientY - area.top - grab[1]) / area.height) * 2), camera);
        const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
        if (!hit) return;
        hit.sub(at);
        [dx, dy] = [hit.dot(U), hit.dot(V)];
        move(dx, dy, false);
      };
      const end = () => { dot.removeEventListener('pointermove', go); dot.removeEventListener('pointerup', end); dot.removeEventListener('pointercancel', end); move(dx, dy, true); };
      dot.addEventListener('pointermove', go);
      dot.addEventListener('pointerup', end);
      dot.addEventListener('pointercancel', end);
    },
    hold(axis, event, value, change, done) {
      held = true;
      const from = [event.clientX, event.clientY];
      const [dx, dy] = perStep(axis);
      const length = dx * dx + dy * dy || 1;
      const pill = event.currentTarget instanceof HTMLElement ? event.currentTarget : pills()[axis]!;
      let sent = value;
      const move = (next: PointerEvent) => {
        const raw = value + ((next.clientX - from[0]) * dx + (next.clientY - from[1]) * dy) / length;
        const snap = value < 100 ? 1 : value < 400 ? 5 : 10;
        const to = Math.max(0, Math.round(raw / snap) * snap);
        if (to !== sent) { sent = to; change(to); }
      };
      const end = () => {
        pill.removeEventListener('pointermove', move);
        pill.removeEventListener('pointerup', end);
        pill.removeEventListener('pointercancel', end);
        held = false;
        radius = box.getSize(new THREE.Vector3()).length() / 2;
        fit();
        wake();
        done();
      };
      pill.addEventListener('pointermove', move);
      pill.addEventListener('pointerup', end);
      pill.addEventListener('pointercancel', end);
    },
    stop() {
      cancelAnimationFrame(frame);
      watch.disconnect();
      window.removeEventListener('pointerdown', seeHand, true);
      window.removeEventListener('pointermove', seeHand, true);
      tag.remove();
      lineUp.geometry.dispose();
      lineUp.material.dispose();
      ghost.geometry.dispose();
      ghost.material.dispose();
      lines.geometry.dispose();
      lines.material.dispose();
      ground.stop();
      letGo();
      // The controls listen on the page and look for it through the canvas, which has left the page by now. Put back for a moment, they find it and let go.
      document.body.append(renderer.domElement);
      controls.dispose();
      gizmo.dispose();
      // three.js shares one small picture between every view, and it remembers each view it was in until it is let go of.
      for (const one of looks.all()) (renderer.properties.get(one) as { uniforms?: { dfgLUT?: { value?: Three.Texture | null } } }).uniforms?.dfgLUT?.value?.dispose();
      looks.stop();
      warm.dispose();
      clear();
      scene.environment?.dispose();
      sun.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // browsers only allow so many, and do not take them back by themselves
      renderer.domElement.remove();
    },
  };
}

// Our drawings measure depth going away from you, three.js measures it coming towards you, so depth is turned round here.
function shapeOf(THREE: typeof Three, solid: Solid) {
  const mesh = solid.bites?.length || solid.ease || solid.less?.length || solid.more?.length || solid.only?.length ? carved(solid) : null;
  if (mesh) {
    const shape = new THREE.BufferGeometry();
    const spots = new Float32Array(mesh.triangles.length * 3);
    mesh.triangles.forEach((corner, i) => { for (let k = 0; k < 3; k += 1) spots[i * 3 + k] = mesh.points[corner * 3 + k]; });
    shape.setAttribute('position', new THREE.BufferAttribute(spots, 3));
    shape.computeVertexNormals();
    return shape;
  }
  if (solid.made) {
    const { points, faces } = solid.made;
    const spots = new Float32Array(faces.length * 9);
    const outwards = volumeOf({ points: points.map((n, i) => (i % 3 === 2 ? -n : n)), faces }) > 0 ? [0, 1, 2] : [0, 2, 1];
    faces.forEach((face, i) => outwards.forEach((k, j) => { for (let c = 0; c < 3; c += 1) spots[i * 9 + j * 3 + c] = points[face[k] * 3 + c] * (c === 2 ? -1 : 1); }));
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.BufferAttribute(spots, 3));
    shape.computeVertexNormals();
    return shape;
  }
  // Anything plain can be shown at once, before the kernel is here.
  const { at, U, V, W, deep, loops: [outer, ...openings] } = standing(solid, 0.1);
  const points = (loop: Loop) => loop.map(([x, y]) => new THREE.Vector2(x, y));
  const face = new THREE.Shape(points(outer));
  for (const loop of openings) face.holes.push(new THREE.Path(points(loop)));
  const [x, y, z, corner] = [U, V, W, at].map((side) => new THREE.Vector3(...side));
  return new THREE.ExtrudeGeometry(face, { depth: deep, bevelEnabled: false }).applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(corner));
}
