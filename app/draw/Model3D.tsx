'use client';

import { useEffect, useRef, useState } from 'react';
import { carved, kernelReady, loadKernel } from '../lib/draw/kernel';
import type { Drawing, Solid } from '../lib/draw/models';
import { stuff as materials, type Stuff } from '../lib/draw/stuff';
import type * as Three from 'three';

export type Handle = { key: string; label: string; value: number; words?: string } | null; // words: shown instead of the number. Left to right, up, and front to back
export type Slice = { axis: 0 | 1 | 2; at: number }; // cut through across, up or front to back, at a share of the way along
type Look = { drawing: Drawing; shape: string; picked: string[]; apart: boolean; slice: Slice | null; kernel?: boolean }; // kernel: here to cut shapes through bars
type Stage = { show: (look: Look) => void; hold: (axis: number, event: PointerEvent, value: number, change: (value: number) => void, done: () => void) => void; stop: () => void };

// The thing in 3D. Drag it to turn it, pull a size to change it, tap a piece to see what it is.
// three.js is only fetched when this first appears. Until then, or where a device cannot show 3D, the drawn picture stays up.
export default function Model3D({ drawing, name, shape, picked, apart, slice, handles, onPick, onPull, onPulled, children }: Look & {
  name: string; handles: Handle[]; onPick: (piece: string | null) => void; onPull: (key: string, value: number) => void; onPulled: () => void; children: React.ReactNode;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const pills = useRef<(HTMLButtonElement | null)[]>([]);
  const pick = useRef(onPick);
  const [ready, setReady] = useState(false);
  const [pulling, setPulling] = useState(-1);
  const [kernel, setKernel] = useState(kernelReady);
  const cuts = drawing.solids.some((solid) => solid.bites?.length);
  useEffect(() => { if (cuts && !kernel) void loadKernel().then(setKernel); }, [cuts, kernel]);
  useEffect(() => { pick.current = onPick; }, [onPick]);

  useEffect(() => {
    let gone = false;
    const element = holder.current!;
    Promise.all([import('three'), import('three/examples/jsm/controls/OrbitControls.js'), import('three/examples/jsm/environments/RoomEnvironment.js')])
      .then(([THREE, { OrbitControls }, { RoomEnvironment }]) => { if (!gone) { stage.current = setUp(THREE, OrbitControls, RoomEnvironment, element, () => pills.current, (piece) => pick.current(piece)); setReady(true); } })
      .catch(() => {}); // no WebGL: the picture stays
    return () => { gone = true; stage.current?.stop(); stage.current = null; };
  }, []);

  useEffect(() => { if (ready) stage.current?.show({ drawing, shape, picked, apart, slice, kernel }); }, [ready, drawing, shape, picked, apart, slice, kernel]);

  return (
    <div className={pulling >= 0 ? 'draw-3d is-pulling' : 'draw-3d'}>
      <div ref={holder} className={ready ? 'draw-canvas is-ready' : 'draw-canvas'} role="img" aria-label={`${name} in 3D. Drag to turn it.`} />
      {!ready && children}
      {ready && handles.map((handle, axis) => handle && (
        <button key={handle.key} ref={(element) => { pills.current[axis] = element; }} type="button" className={pulling === axis ? 'draw-pull is-held' : 'draw-pull'} hidden={apart || Boolean(slice)}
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
  element: HTMLDivElement, pills: () => (HTMLButtonElement | null)[], onPick: (piece: string | null) => void): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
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
  controls.enableZoom = false; // the page keeps the scroll wheel
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.62;
  const knife = new THREE.Plane();
  renderer.localClippingEnabled = true;
  // Where it is cut you see the inside of each piece, so that side is given one flat colour, like the hatching on a drawing.
  const inside = new THREE.MeshBasicMaterial({ color: '#ffa400', side: THREE.BackSide, clippingPlanes: [knife] });
  const stuff = {
    ...(Object.fromEntries(Object.entries(materials).map(([id, facts]) => [id, new THREE.MeshStandardMaterial(facts.look)])) as Record<Stuff, Three.MeshStandardMaterial>),
    panel: new THREE.MeshStandardMaterial({ color: '#23265e', metalness: 0.2, roughness: 0.2 }),
  };
  const chosen = new THREE.MeshStandardMaterial({ color: '#ffa400', roughness: 0.5 });
  const edge = new THREE.LineBasicMaterial({ color: '#2a2a72', transparent: true, opacity: 0.5 });

  let model = new THREE.Group();
  scene.add(model);
  let box = new THREE.Box3();
  let radius = 1;
  let frame = 0;
  let last: Look | null = null;
  let held = false;
  let spread = 0; // 0 together, 1 taken apart
  const home = new THREE.Vector3(); // where the model should settle
  let distance = 1;
  const quick = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const farEnough = () => {
    const half = Math.min((camera.fov * Math.PI) / 360, Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect));
    return (radius / Math.sin(half)) * (last?.apart ? 1.45 : 1.12);
  };
  const fit = () => {
    const width = element.clientWidth || 1;
    const height = element.clientHeight || 1;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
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
    for (const child of model.children) if (child.userData.middle) child.position.copy(child.userData.middle as Three.Vector3).sub(box.getCenter(centre)).multiplyScalar(spread * 0.55);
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
  const press = (event: PointerEvent) => { down = [event.clientX, event.clientY]; };
  const tap = (event: PointerEvent) => {
    if (Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 6) return;
    const area = element.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((event.clientX - area.left) / area.width) * 2 - 1, 1 - ((event.clientY - area.top) / area.height) * 2), camera);
    const hit = ray.intersectObjects(model.children.filter((child) => child instanceof THREE.Mesh && !child.userData.inside), false).find((one) => !last?.slice || knife.distanceToPoint(one.point) >= 0);
    onPick((hit?.object.userData.piece as string | undefined) ?? null);
  };
  renderer.domElement.addEventListener('pointerdown', press);
  renderer.domElement.addEventListener('pointerup', tap);

  const clear = () => { model.traverse((child) => { if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) child.geometry.dispose(); }); scene.remove(model); };

  return {
    show(look) {
      const same = last?.drawing === look.drawing && (last.kernel === look.kernel || !look.drawing.solids.some((solid) => solid.bites));
      const first = !last || last.shape !== look.shape;
      const anchor = box.min.clone().add(model.position); // while a size is pulled, the far corner stays still
      last = look;
      if (!same) {
        clear();
        model = new THREE.Group();
        for (const solid of look.drawing.solids) {
          const shape = shapeOf(THREE, solid);
          shape.computeBoundingBox();
          const mesh = new THREE.Mesh(shape, stuff[solid.material]);
          mesh.castShadow = mesh.receiveShadow = true;
          mesh.userData = { piece: solid.part ?? solid.piece, material: solid.material, middle: solid.seam ? null : shape.boundingBox!.getCenter(new THREE.Vector3()) };
          model.add(mesh);
          const core = new THREE.Mesh(shape, inside);
          core.userData = { inside: true, middle: mesh.userData.middle };
          core.visible = false;
          model.add(core);
          if (!solid.seam) { const lines = new THREE.LineSegments(new THREE.EdgesGeometry(shape, 30), edge); lines.userData = { middle: mesh.userData.middle }; model.add(lines); }
        }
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
      const planes = look.slice ? [knife] : null;
      for (const one of [...Object.values(stuff), chosen, edge]) if ((one.clippingPlanes?.length ?? 0) !== (planes?.length ?? 0)) { one.clippingPlanes = planes; one.needsUpdate = true; }
      for (const child of model.children) if (child.userData.inside) child.visible = Boolean(look.slice); else if (child instanceof THREE.Mesh) child.material = look.picked.includes(child.userData.piece as string) ? chosen : stuff[child.userData.material as keyof typeof stuff];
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
      controls.dispose();
      clear();
      scene.environment?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

// Our drawings measure depth going away from you, three.js measures it coming towards you, so depth is turned round here.
export function shapeOf(THREE: typeof Three, solid: Solid) {
  const { at, u, v, w, hollow, holes, face: edgeOf, inner } = solid;
  const mesh = solid.bites?.length ? carved(solid) : null;
  if (mesh) {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(mesh.triangles.flat().flatMap((i) => mesh.points[i]), 3));
    shape.computeVertexNormals();
    return shape;
  }
  const turn = ([x, y, z]: [number, number, number]) => new THREE.Vector3(x, y, -z);
  let edges = [turn(u), turn(v), turn(w)];
  const lengths = () => edges.map((item) => item.length());
  if (hollow) { // run the tube along its length so its open ends show
    const long = lengths().indexOf(Math.max(...lengths()));
    edges = [edges[(long + 1) % 3], edges[(long + 2) % 3], edges[long]];
  }
  const [a, b, c] = lengths();
  const points = (list: [number, number][]) => list.map(([x, y]) => new THREE.Vector2(x, y));
  const face = new THREE.Shape(points(edgeOf ?? [[0, 0], [a, 0], [a, b], [0, b]]));
  if (hollow) face.holes.push(new THREE.Path(points([[hollow, hollow], [hollow, b - hollow], [a - hollow, b - hollow], [a - hollow, hollow]])));
  for (const loop of inner ?? []) face.holes.push(new THREE.Path(points(loop)));
  for (const hole of holes ?? []) face.holes.push(new THREE.Path().absarc(hole.x, hole.y, hole.d / 2, 0, Math.PI * 2, true) as Three.Path);
  const shape = new THREE.ExtrudeGeometry(face, { depth: c, bevelEnabled: false, curveSegments: 24 });
  const [x, y, z] = edges.map((item) => item.clone().normalize());
  const mirrored = new THREE.Vector3().crossVectors(x, y).dot(z) < 0;
  shape.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(turn(at)));
  if (mirrored) { // keep the faces pointing outwards
    const position = shape.getAttribute('position').array as Float32Array;
    for (let i = 0; i < position.length; i += 9) for (let k = 0; k < 3; k += 1) [position[i + 3 + k], position[i + 6 + k]] = [position[i + 6 + k], position[i + 3 + k]];
  }
  shape.computeVertexNormals();
  return shape;
}
