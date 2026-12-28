'use client';

import { useEffect, useRef, useState } from 'react';
import { carved, kernelReady, loadKernel } from '../lib/draw/kernel';
import { volumeOf } from '../lib/draw/forms';
import type { Drawing } from '../lib/draw/models';
import type { Result } from '../lib/draw/load';
import type { Loop } from '../lib/draw/shapes';
import { standing, type Solid } from '../lib/draw/solid';
import type { Vec } from '../lib/draw/vec';
import { twoFingers } from './fingers';
import { dress, looksFor, smooth, warmed } from './looks';
import type * as Three from 'three';

export type Handle = { key: string; label: string; value: number; words?: string } | null; // words: shown instead of the number. Left to right, up, and front to back
export type Slice = { axis: 0 | 1 | 2; at: number }; // cut through across, up or front to back, at a share of the way along
export type Touch = { id: string | null; x: number; y: number; at?: Vec; out?: Vec }; // x, y: on screen. at and out: where on the piece, and which way that side looks, as the drawing measures
export type HandMode = 'move' | 'turn' | 'stretch';
export type Moved = { how: 'move'; by: Vec } | { how: 'turn'; turn: [Vec, Vec, Vec] } | { how: 'stretch'; by: Vec }; // turn: where the three directions of the drawing go
export type Swinging = { ids: string[]; at: Vec; axis: 0 | 1 | 2; deg: number };
export type View3 = { zoom: (by: number) => void; fit: () => void; photo: () => string };
type Look = { drawing: Drawing; shape: string; picked: string[]; apart: boolean; slice: Slice | null; kernel?: boolean; plain?: boolean; hand?: HandMode | null; basis?: [Vec, Vec, Vec] | null; swing?: Swinging[]; heat?: Record<string, number> | null; skin?: Result['skin'] }; // plain: colours only, no patterns. hand: how the chosen piece is moved by hand, along basis // kernel: here to cut shapes through bars
type Stage = { show: (look: Look) => void; hold: (axis: number, event: PointerEvent, value: number, change: (value: number) => void, done: () => void) => void; view: View3; stop: () => void };

// The thing in 3D. Drag it to turn it, pull a size to change it, tap a piece to see what it is.
// three.js is only fetched when this first appears. Until then, or where a device cannot show 3D, the drawn picture stays up.
export default function Model3D({ drawing, name, shape, picked, apart, slice, plain, hand, basis, swing, heat, skin, view3, handles, onPick, onEdit, onMenu, onMoved, onPull, onPulled, children }: Look & {
  view3?: React.RefObject<View3 | null>; onEdit: (piece: string) => void; onMenu: (touch: Touch) => void; onMoved: (moved: Moved) => void;
  name: string; handles: Handle[]; onPick: (piece: string | null, more: boolean) => void; onPull: (key: string, value: number) => void; onPulled: () => void; children?: () => React.ReactNode; // children: what to show until 3D is there
}) {
  const holder = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const pills = useRef<(HTMLButtonElement | null)[]>([]);
  const told = useRef({ onPick, onEdit, onMenu, onMoved });
  const [ready, setReady] = useState(false);
  const [again, setAgain] = useState(0); // set up once more, after the device took its graphics memory back
  const [pulling, setPulling] = useState(-1);
  const [kernel, setKernel] = useState(kernelReady);
  const cuts = drawing.solids.some((solid) => solid.bites?.length || solid.ease || solid.less?.length || solid.more?.length || solid.only?.length);
  useEffect(() => { if (cuts && !kernel) void loadKernel().then(setKernel); }, [cuts, kernel]);
  useEffect(() => { told.current = { onPick, onEdit, onMenu, onMoved }; });

  useEffect(() => {
    let gone = false;
    const element = holder.current!;
    let wait = 0;
    const lost = () => { setReady(false); if (again < 8) wait = window.setTimeout(() => setAgain(again + 1), 400); }; // phones do this when you look at another app
    element.addEventListener('webglcontextlost', lost, true);
    Promise.all([import('three'), import('three/examples/jsm/controls/OrbitControls.js'), import('three/examples/jsm/environments/RoomEnvironment.js'), import('three/examples/jsm/controls/TransformControls.js')])
      .then(([THREE, { OrbitControls }, { RoomEnvironment }, { TransformControls }]) => { if (!gone) { stage.current = setUp(THREE, OrbitControls, RoomEnvironment, element, () => pills.current, TransformControls, told); if (view3) view3.current = stage.current.view; setReady(true); } })
      .catch(() => {}); // no WebGL: the picture stays
    return () => { gone = true; window.clearTimeout(wait); element.removeEventListener('webglcontextlost', lost, true); stage.current?.stop(); stage.current = null; if (view3) view3.current = null; };
  }, [view3, again]);

  useEffect(() => { if (ready) stage.current?.show({ drawing, shape, picked, apart, slice, kernel, plain, hand, basis, swing, heat, skin }); }, [ready, drawing, shape, picked, apart, slice, kernel, plain, hand, basis, swing, heat, skin]);

  return (
    <div className={pulling >= 0 ? 'draw-3d is-pulling' : 'draw-3d'}>
      <div ref={holder} className={ready ? 'draw-canvas is-ready' : 'draw-canvas'} role="img" aria-label={`${name} in 3D. Drag to turn it.`} />
      {!ready && children?.()}
      {ready && handles.map((handle, axis) => handle && (
        <button key={handle.key} ref={(element) => { pills.current[axis] = element; }} type="button" className={pulling === axis ? 'draw-pull is-held' : 'draw-pull'} hidden={apart || Boolean(slice) || Boolean(hand)}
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

function setUp(THREE: typeof Three, OrbitControls: typeof import('three/examples/jsm/controls/OrbitControls.js').OrbitControls, Room: typeof import('three/examples/jsm/environments/RoomEnvironment.js').RoomEnvironment,
  element: HTMLDivElement, pills: () => (HTMLButtonElement | null)[], Gizmo: typeof import('three/examples/jsm/controls/TransformControls.js').TransformControls,
  told: React.RefObject<{ onPick: (piece: string | null, more: boolean) => void; onEdit: (piece: string) => void; onMenu: (touch: Touch) => void; onMoved: (moved: Moved) => void }>): Stage {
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
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: '#2a2a72', opacity: 0.16 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 200000);
  camera.position.set(0.72, 0.5, 1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableZoom = false; // done by hand below, with the slide
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.62;
  const knife = new THREE.Plane();
  renderer.localClippingEnabled = true;
  // Where it is cut you see the inside of each piece, so that side is given one flat colour, like the hatching on a drawing.
  const inside = new THREE.MeshBasicMaterial({ color: '#ffa400', side: THREE.BackSide, clippingPlanes: [knife] });
  const looks = looksFor(THREE);
  const edge = new THREE.LineBasicMaterial({ color: '#2a2a72', transparent: true, opacity: 0.5 });
  const strong = new THREE.LineBasicMaterial({ color: '#ff8a00' }); // round what is chosen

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
  gizmo.setSize(0.8);
  const rest = new THREE.Matrix4(); // where the grip was when it was taken hold of
  const flip = (p: Three.Vector3): Vec => [p.x, p.y, -p.z];
  scene.add(gizmo.getHelper());
  let grabbed = false;
  gizmo.addEventListener('change', () => wake());
  gizmo.addEventListener('dragging-changed', ({ value }) => {
    controls.enabled = !value;
    if (value) { grabbed = true; grip.updateMatrix(); rest.copy(grip.matrix); return; }
    grip.updateMatrix();
    const by = grip.matrix.clone().multiply(rest.clone().invert());
    if (gizmo.mode === 'translate') { const d = grip.position.clone().sub(new THREE.Vector3().setFromMatrixPosition(rest)); if (d.length() > 0.05) told.current.onMoved({ how: 'move', by: flip(d) }); }
    else if (gizmo.mode === 'rotate') { const m = new THREE.Matrix4().extractRotation(by); told.current.onMoved({ how: 'turn', turn: [[1, 0, 0], [0, 1, 0], [0, 0, -1]].map(([x, y, z]) => flip(new THREE.Vector3(x, y, z).applyMatrix4(m))) as [Vec, Vec, Vec] }); }
    else told.current.onMoved({ how: 'stretch', by: grip.scale.toArray() as Vec });
    grip.scale.setScalar(1);
    window.setTimeout(() => { grabbed = false; place(); wake(); }, 0);
  });
  gizmo.addEventListener('objectChange', () => { place(); });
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
  const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };
  const centre = new THREE.Vector3();
  const spot = new THREE.Vector3();

  const tick = () => {
    frame = 0;
    let moving = controls.update();
    if (!held) { // ease back to the middle once a size is let go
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
    if (last?.slice) { // the knife moves with the model
      const { axis, at } = last.slice;
      const way = axes[axis].clone().negate();
      const from = box.min.getComponent(axis) + (box.max.getComponent(axis) - box.min.getComponent(axis)) * at + model.position.getComponent(axis);
      knife.set(way, from);
    }
    renderer.render(scene, camera);
    placePills();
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
  const placePills = () => pills().forEach((pill, axis) => {
    if (!pill) return;
    const [x, y] = onScreen(faceOf(axis).clone());
    const [dx, dy] = perStep(axis);
    const w = pill.offsetWidth / 2 + 6;
    pill.style.transform = `translate(${Math.min(element.clientWidth - w, Math.max(w, x))}px, ${Math.min(element.clientHeight - 24, Math.max(24, y))}px) translate(-50%, -50%)`;
    const angle = Math.atan2(dy, dx);
    pill.style.setProperty('--turn', `${angle}rad`);
    pill.style.setProperty('--off', `${Math.min(pill.offsetWidth / 2 / (Math.abs(Math.cos(angle)) || 0.01), pill.offsetHeight / 2 / (Math.abs(Math.sin(angle)) || 0.01)) + 9}px`);
    pill.style.visibility = Math.hypot(dx, dy) * radius < element.clientHeight * 0.06 ? 'hidden' : 'visible';
  });

  const ray = new THREE.Raycaster();
  let down = [0, 0];
  let hold = 0;
  const fingers = new Map<number, [number, number]>();
  let pinch: { gap: number; near: number; x: number; y: number; slid: [number, number] } | null = null;
  const menuAt = (event: { clientX: number; clientY: number }) => { const hit = hitAt(event); const out = hit?.face?.normal.clone().transformDirection(hit.object.matrixWorld); const p = hit?.point.clone().sub(model.position); told.current.onMenu({ id: (hit?.object.userData.piece as string | undefined) ?? null, x: event.clientX, y: event.clientY, ...(p && out ? { at: flip(p), out: flip(out) } : {}) }); };
  const press = (event: PointerEvent) => {
    down = [event.clientX, event.clientY];
    window.clearTimeout(hold);
    if (event.pointerType !== 'mouse') {
      fingers.set(event.pointerId, down as [number, number]);
      if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = { gap: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, near, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, slid: [slidX, slidY] }; controls.enabled = false; } else hold = window.setTimeout(() => { hold = -1; menuAt(event); }, 520); // a finger held still is a right click
    }
  };
  const slide = (event: PointerEvent) => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, [event.clientX, event.clientY]);
    if (Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 8) { window.clearTimeout(hold); }
    if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()]; const by = Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.gap; closer(pinch.near * by); const h = element.clientHeight || 1; slideTo(pinch.slid[0] + ((a[0] + b[0]) / 2 - pinch.x) / h, pinch.slid[1] + ((a[1] + b[1]) / 2 - pinch.y) / h); }
  };
  const lift = (event: PointerEvent) => { fingers.delete(event.pointerId); if (fingers.size < 2) pinch = null; if (!fingers.size) controls.enabled = true; window.clearTimeout(hold); };
  const closer = (to: number) => { near = Math.min(12, Math.max(0.4, to)); distance = farEnough(); wake(); };
  const right = (event: MouseEvent) => { event.preventDefault(); if (hold !== -1) menuAt(event); };
  const twice = (event: MouseEvent) => { const id = hitAt(event)?.object.userData.piece as string | undefined; if (id) told.current.onEdit(id); };
  const tap = (event: PointerEvent) => {
    lift(event);
    if (hold === -1 || event.button === 2 || grabbed || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 6) return;
    told.current.onPick((hitAt(event)?.object.userData.piece as string | undefined) ?? null, event.shiftKey || event.ctrlKey || event.metaKey);
  };
  const hitAt = (event: { clientX: number; clientY: number }) => {
    const area = element.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((event.clientX - area.left) / area.width) * 2 - 1, 1 - ((event.clientY - area.top) / area.height) * 2), camera);
    return ray.intersectObjects(model.children.filter((child) => child instanceof THREE.Mesh && !child.userData.inside), false).find((one) => !last?.slice || knife.distanceToPoint(one.point) >= 0);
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
    around.getCenter(grip.position).add(held ? model.position : home);
    grip.quaternion.identity();
    if (last.hand === 'stretch' && last.basis) { const [x, y, z] = last.basis.map(([a, b, c]) => new THREE.Vector3(a, b, -c).normalize()); if (x.clone().cross(y).dot(z) < 0) z.negate(); grip.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
    gizmo.setMode(({ move: 'translate', turn: 'rotate', stretch: 'scale' } as const)[last.hand]);
    gizmo.setTranslationSnap(1);
    gizmo.setRotationSnap(Math.PI / 36);
    gizmo.setSpace(last.hand === 'stretch' ? 'local' : 'world');
    gizmo.attach(grip);
  };
  const view: View3 = {
    zoom: (by) => closer(near * by), fit: () => { slideTo(0, 0); closer(1); },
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
      last = look;
      if (!same) {
        clear();
        model = new THREE.Group();
        for (const solid of look.drawing.solids) {
          const shape = smooth(THREE, dress(THREE, shapeOf(THREE, solid), solid));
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
          if (!solid.seam) { const lines = new THREE.LineSegments(new THREE.EdgesGeometry(shape, 30), edge); lines.userData = { piece: mesh.userData.piece, middle: mesh.userData.middle }; model.add(lines); }
        }
        // Welds, bolts and pins. They cannot be chosen, and step aside when it is taken apart.
        for (const solid of look.drawing.fixed ?? []) { const mesh = new THREE.Mesh(shapeOf(THREE, solid), looks.of(solid, false, Boolean(look.plain))); mesh.userData = { solid, fixed: true }; mesh.raycast = () => {}; model.add(mesh); }
        box = new THREE.Box3().setFromObject(model);
        box.getCenter(home).negate();
        if (held) model.position.copy(anchor).sub(box.min);
        else {
          radius = box.getSize(new THREE.Vector3()).length() / 2;
          if (first) model.position.copy(home); else model.position.copy(anchor).sub(box.min);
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
      for (const child of model.children) if (child instanceof THREE.Mesh && !child.userData.inside) looks.of(child.userData.solid as Solid, look.picked.includes(child.userData.piece as string), Boolean(look.plain)); // made before the knife is set on them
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
      for (const child of model.children) if (child.userData.warm) continue; else if (child.userData.inside) child.visible = Boolean(look.slice); else if (child instanceof THREE.Mesh) child.material = warmth(child) ?? looks.of(child.userData.solid as Solid, look.picked.includes(child.userData.piece as string), Boolean(look.plain)); else if (child instanceof THREE.LineSegments) child.material = look.picked.includes(child.userData.piece as string) ? strong : edge;
      place();
      grips();
      if (!held) { fit(); if (first) camera.position.setLength(distance); }
      controls.update();
      wake();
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
