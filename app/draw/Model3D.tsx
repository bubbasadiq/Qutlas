'use client';

import { useEffect, useRef, useState } from 'react';
import type { Drawing, Solid } from '../lib/draw/models';
import type * as Three from 'three';

type Stage = { show: (drawing: Drawing, refit: boolean) => void; stop: () => void };

// The part in 3D, turned with a finger or the mouse. three.js is only fetched when this first appears.
// Until it is ready, or where a device cannot show 3D, the drawn picture passed as children stays up.
export default function Model3D({ drawing, name, shape, children }: { drawing: Drawing; name: string; shape: string; children: React.ReactNode }) {
  const holder = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const shown = useRef('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let gone = false;
    const element = holder.current!;
    Promise.all([import('three'), import('three/examples/jsm/controls/OrbitControls.js')])
      .then(([THREE, { OrbitControls }]) => { if (!gone) { stage.current = setUp(THREE, OrbitControls, element); setReady(true); } })
      .catch(() => {}); // no WebGL: the picture stays
    return () => { gone = true; stage.current?.stop(); stage.current = null; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    stage.current?.show(drawing, shown.current !== shape);
    shown.current = shape;
  }, [ready, drawing, shape]);

  return <div className="draw-3d"><div ref={holder} className={ready ? 'draw-canvas is-ready' : 'draw-canvas'} role="img" aria-label={`${name} in 3D. Drag to turn it.`} />{!ready && children}</div>;
}

function setUp(THREE: typeof Three, OrbitControls: typeof import('three/examples/jsm/controls/OrbitControls.js').OrbitControls, element: HTMLDivElement): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  element.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#a9b4c0', 2.1));
  const sun = new THREE.DirectionalLight('#ffffff', 2.2);
  sun.position.set(2, 5, 3);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 200000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableZoom = false; // the page keeps the scroll wheel
  controls.enablePan = false;
  controls.enableDamping = true;
  const steel = new THREE.MeshStandardMaterial({ color: '#b9c3cc', metalness: 0.35, roughness: 0.5 });
  const wood = new THREE.MeshStandardMaterial({ color: '#dcb988', roughness: 0.75 });
  const edge = new THREE.LineBasicMaterial({ color: '#2a2a72', transparent: true, opacity: 0.55 });
  let model = new THREE.Group();
  scene.add(model);
  let radius = 1;
  let frame = 0;

  const fit = () => {
    const width = element.clientWidth || 1;
    const height = element.clientHeight || 1;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const back = () => {
    const half = Math.min(camera.fov / 2, (Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) * 180) / Math.PI);
    return (radius / Math.sin((half * Math.PI) / 180)) * 1.1;
  };
  const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };
  const tick = () => {
    frame = 0;
    const moving = controls.update();
    renderer.render(scene, camera);
    if (moving) wake();
  };
  controls.addEventListener('change', wake);
  const watch = new ResizeObserver(() => { fit(); camera.position.setLength(back()); controls.update(); wake(); });
  watch.observe(element);

  const clear = () => { model.traverse((child) => { if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) child.geometry.dispose(); }); scene.remove(model); };

  return {
    show(drawing, refit) {
      clear();
      model = new THREE.Group();
      for (const solid of drawing.solids) {
        const shape = shapeOf(THREE, solid);
        model.add(new THREE.Mesh(shape, solid.material === 'steel' ? steel : wood), new THREE.LineSegments(new THREE.EdgesGeometry(shape, 30), edge));
      }
      const box = new THREE.Box3().setFromObject(model);
      model.position.copy(box.getCenter(new THREE.Vector3()).negate());
      radius = box.getSize(new THREE.Vector3()).length() / 2;
      scene.add(model);
      fit();
      if (refit) camera.position.set(0.72, 0.5, 1);
      camera.position.setLength(back());
      camera.near = radius / 20;
      camera.far = radius * 40;
      camera.updateProjectionMatrix();
      controls.update();
      wake();
    },
    stop() {
      cancelAnimationFrame(frame);
      watch.disconnect();
      controls.dispose();
      clear();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

// Our drawings measure depth going away from you, three.js measures it coming towards you, so depth is turned round here.
function shapeOf(THREE: typeof Three, { at, u, v, w, hollow, holes }: Solid) {
  const turn = ([x, y, z]: [number, number, number]) => new THREE.Vector3(x, y, -z);
  let edges = [turn(u), turn(v), turn(w)];
  const lengths = () => edges.map((item) => item.length());
  if (hollow) { // run the tube along its length so its open ends show
    const long = lengths().indexOf(Math.max(...lengths()));
    edges = [edges[(long + 1) % 3], edges[(long + 2) % 3], edges[long]];
  }
  const [a, b, c] = lengths();
  const face = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(a, 0), new THREE.Vector2(a, b), new THREE.Vector2(0, b)]);
  if (hollow) face.holes.push(new THREE.Path([new THREE.Vector2(hollow, hollow), new THREE.Vector2(hollow, b - hollow), new THREE.Vector2(a - hollow, b - hollow), new THREE.Vector2(a - hollow, hollow)]));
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
