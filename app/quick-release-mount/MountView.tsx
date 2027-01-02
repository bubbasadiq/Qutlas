'use client';

import { useEffect, useRef, useState } from 'react';
import type * as Three from 'three';

// The mount in 3D. Drag to turn it, and the button lets the payload go or clips it back.
// The model is a short list of parts, then each part's corners (in 1/500 mm) and triangles.
type Part = { name: string; v: number; f: number };
type Go = (open: boolean) => void;
const paint: Record<string, [string, number, number]> = { drone: ['#2a2a72', .55, .42], payload: ['#c9ccd2', .85, .34], slide: ['#ffa400', .25, .42], bar: ['#ffa400', .25, .42], lock: ['#ffa400', .25, .42], seal: ['#e9e6dc', 0, .8], spring: ['#a5aab2', .9, .3], screw: ['#b9bec6', .9, .3] };
const pull = 4.3; // mm the slide travels
const back = 2.5; // mm the thumb screw backs out
const fall = 20; // mm the payload comes down, to show what is inside

export default function MountView() {
  const holder = useRef<HTMLDivElement>(null);
  const go = useRef<Go | null>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let stop: (() => void) | null = null;
    let gone = false;
    Promise.all([import('three'), import('three/examples/jsm/controls/OrbitControls.js'), import('three/examples/jsm/environments/RoomEnvironment.js'), import('three/examples/jsm/utils/BufferGeometryUtils.js'), fetch('/models/mount.bin').then((answer) => { if (!answer.ok) throw new Error('no model'); return answer.arrayBuffer(); })])
      .then(([THREE, { OrbitControls }, { RoomEnvironment }, { toCreasedNormals }, data]) => {
        if (gone || !holder.current) return;
        const made = setUp(THREE, OrbitControls, RoomEnvironment, toCreasedNormals, holder.current, data);
        stop = made.stop; go.current = made.go; setReady(true);
      })
      .catch(() => {}); // no 3D here: the picture stays
    return () => { gone = true; stop?.(); };
  }, []);

  function turn() { go.current?.(!open); setOpen(!open); }

  return (
    <div className="mount-view">
      <div ref={holder} className="mount-canvas" role="img" aria-label="The quick-release mount in 3D. Drag to turn it." />
      {!ready && <img src="/images/quick-release-mount.webp" width="2000" height="1120" alt="A small square two-part mount with an amber pull grip at the front" />}
      {ready && <button type="button" className="secondary-button" onClick={turn}>{open ? 'Clip it back' : 'Release it'}</button>}
    </div>
  );
}

function setUp(THREE: typeof Three, OrbitControls: typeof import('three/examples/jsm/controls/OrbitControls.js').OrbitControls, RoomEnvironment: typeof import('three/examples/jsm/environments/RoomEnvironment.js').RoomEnvironment, creased: typeof import('three/examples/jsm/utils/BufferGeometryUtils.js').toCreasedNormals, element: HTMLElement, data: ArrayBuffer) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = .92;
  element.append(renderer.domElement);
  const scene = new THREE.Scene();
  const light = new THREE.PMREMGenerator(renderer);
  const room = light.fromScene(new RoomEnvironment(), .03);
  scene.environment = room.texture;
  const sun = new THREE.DirectionalLight('#ffffff', 1.6); sun.position.set(60, 120, 90); scene.add(sun);

  const length = new DataView(data).getUint32(0, true);
  const parts: Part[] = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length)));
  const model = new THREE.Group(); model.rotation.x = -Math.PI / 2; scene.add(model); // the design is drawn with up as its third direction
  const slide = new THREE.Group(), down = new THREE.Group(), lock = new THREE.Group(), still = new THREE.Group();
  const coils: Three.Mesh[] = [];
  model.add(slide, down, lock, still);
  let from = 4 + length;
  for (const part of parts) {
    const corners = new Float32Array(new Int16Array(data.slice(from, from + part.v * 6))).map((one) => one / 500); from += part.v * 6;
    const faces = new Uint16Array(data.slice(from, from + part.f * 6)); from += part.f * 6;
    const plain = new THREE.BufferGeometry();
    plain.setAttribute('position', new THREE.BufferAttribute(corners, 3)); plain.setIndex(new THREE.BufferAttribute(faces, 1));
    const [color, metalness, roughness] = paint[part.name];
    const mesh = new THREE.Mesh(creased(plain, .6), new THREE.MeshStandardMaterial({ color, metalness, roughness }));
    plain.dispose();
    if (part.name === 'spring') { mesh.geometry.translate(0, -15.3, 0); mesh.position.y = 15.3; coils.push(mesh); } // it is squeezed from its far end
    (part.name === 'lock' ? lock : part.name === 'payload' ? down : /slide|bar|screw/.test(part.name) ? slide : still).add(mesh);
  }

  const camera = new THREE.PerspectiveCamera(24, 1, 10, 1000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false; controls.enableZoom = false; controls.enableDamping = true;
  renderer.domElement.style.touchAction = 'pan-y'; // a finger going up or down still moves the page
  camera.position.set(105, 50, 165); controls.target.set(0, -21, 4);

  let at = 0, want = 0, last = 0, frame = 0;
  const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
  function pose() { // the thumb screw first, then the grip, then the payload
    const turned = ease(at / .28), drawn = ease((at - .28) / .22), dropped = ease((at - .52) / .48);
    lock.position.x = back * turned;
    slide.position.y = -pull * drawn;
    for (const coil of coils) coil.scale.y = (7.4 - pull * drawn) / 7.4;
    down.position.z = -fall * dropped;
  }
  function draw(now: number) {
    const step = Math.min(.05, (now - last) / 1000); last = now;
    if (at !== want) { at = want > at ? Math.min(want, at + step / 1.9) : Math.max(want, at - step / 1.9); pose(); }
    const moving = controls.update();
    renderer.render(scene, camera);
    frame = at !== want || moving ? requestAnimationFrame(draw) : 0;
  }
  const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(draw); } };
  controls.addEventListener('change', wake); controls.addEventListener('start', wake);
  const fit = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = element; if (!w || !h) return;
    renderer.setSize(w, h); camera.aspect = w / h; camera.fov = 2 * Math.atan(Math.tan(12 * Math.PI / 180) * Math.max(1, 1.25 / camera.aspect)) * 180 / Math.PI; camera.updateProjectionMatrix(); wake();
  });
  fit.observe(element); pose(); wake();

  return {
    go: (open: boolean) => { want = open ? 1 : 0; if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { at = want; pose(); } wake(); },
    stop: () => { cancelAnimationFrame(frame); fit.disconnect(); controls.dispose(); room.dispose(); light.dispose(); scene.traverse((one) => { if (one instanceof THREE.Mesh) { one.geometry.dispose(); (one.material as Three.Material).dispose(); } }); renderer.dispose(); renderer.domElement.remove(); },
  };
}
