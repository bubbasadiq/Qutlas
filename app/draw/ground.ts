import { gridStep } from '../lib/draw/magnet';
import type * as Three from 'three';

// The grid on the floor in 3D. Its lines fall on round millimetres of the drawing, every fifth is stronger, and it fades out before it ends.
export function groundFor(THREE: typeof Three) {
  const look = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), look);
  lines.raycast = () => {};
  lines.renderOrder = -1;
  let made = '';
  const lay = (radius: number, x: number, z: number) => {
    const step = gridStep(radius / 9);
    const [cx, cz] = [Math.round(x / step / 5) * step * 5, Math.round(z / step / 5) * step * 5];
    const key = `${step},${cx},${cz},${Math.round(Math.log2(radius) * 2)}`;
    if (key === made) return;
    made = key;
    const far = Math.ceil((radius * 3) / step) * step;
    const at: number[] = [];
    const color: number[] = [];
    const put = (px: number, pz: number, strong: boolean) => { at.push(px, 0, pz); const fade = Math.max(0, 1 - Math.hypot(px - cx, pz - cz) / far); color.push(0.33, 0.38, 0.47, (strong ? 0.62 : 0.3) * fade); };
    const bits = 24;
    for (let n = -far; n <= far; n += step) for (let i = 0; i < bits; i += 1) {
      const [a, b] = [-far + (2 * far * i) / bits, -far + (2 * far * (i + 1)) / bits];
      const strong = Math.round(n / step) % 5 === 0;
      if (Math.hypot(n, Math.min(Math.abs(a), Math.abs(b))) > far) continue;
      put(cx + n, cz + a, strong); put(cx + n, cz + b, strong);
      put(cx + a, cz + n, strong); put(cx + b, cz + n, strong);
    }
    lines.geometry.dispose();
    lines.geometry = new THREE.BufferGeometry();
    lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    lines.geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  };
  return { lines, lay, stop: () => { lines.geometry.dispose(); look.dispose(); } };
}
