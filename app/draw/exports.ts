import type { Art } from '../lib/draw/art';
import { joined, loadKernel } from '../lib/draw/kernel';
import type { Drawing } from '../lib/draw/models';

// The drawing as a picture, for a chat or a report.
export async function pngOf(art: Art[], title: string, size: string): Promise<Blob | null> {
  const [w, h, by] = [1600, 1200, 14];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  const face = getComputedStyle(document.body).fontFamily;
  pen.fillStyle = '#ffffff';
  pen.fillRect(0, 0, w, h);
  pen.save();
  pen.translate(100, 40);
  pen.scale(by, by * 0.95);
  pen.lineJoin = 'round';
  for (const item of art) {
    const path = new Path2D();
    if (item.k === 'text') continue;
    if (item.k === 'circle') path.arc(item.x, item.y, item.r, 0, Math.PI * 2);
    else for (const loop of item.k === 'path' ? item.loops : [item.pts]) { loop.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y))); if (item.k === 'path' || !item.open) path.closePath(); }
    if (item.fill) { pen.fillStyle = item.fill; pen.fill(path, 'evenodd'); }
    if (item.stroke) { pen.strokeStyle = item.stroke; pen.lineWidth = item.w ?? 0.2; pen.stroke(path); }
  }
  pen.restore();
  pen.fillStyle = '#14152e';
  pen.font = `700 46px ${face}`;
  pen.fillText(title, 70, h - 90, w - 330);
  pen.font = `400 32px ${face}`;
  pen.fillStyle = '#4f5667';
  pen.fillText(size, 70, h - 42, w - 330);
  pen.textAlign = 'right';
  pen.fillStyle = '#2a2a72';
  pen.fillText('qutlas.com', w - 70, h - 42);
  return new Promise((done) => canvas.toBlob(done, 'image/png'));
}

// The whole thing as one closed solid, for a 3D printer or a scale model. In millimetres, standing up.
// Without the kernel, on a device too old for it, each piece goes in on its own.
export async function stlOf(drawing: Drawing): Promise<Uint8Array> {
  await loadKernel();
  const one = joined(drawing);
  const spots = one ? Float32Array.from(one.triangles.flat().flatMap((i) => one.points[i])) : await apartOf(drawing);
  const count = spots.length / 9;
  const file = new DataView(new ArrayBuffer(84 + count * 50));
  file.setUint32(80, count, true);
  let at = 84;
  for (let i = 0; i < spots.length; i += 9) {
    at += 12; // direction left at zero, which every reader works out for itself
    for (let k = 0; k < 9; k += 3) { file.setFloat32(at, spots[i + k], true); file.setFloat32(at + 4, -spots[i + k + 2], true); file.setFloat32(at + 8, spots[i + k + 1], true); at += 12; }
    at += 2;
  }
  return new Uint8Array(file.buffer);
}
async function apartOf(drawing: Drawing): Promise<Float32Array> {
  const [THREE, { shapeOf }] = await Promise.all([import('three'), import('./Model3D')]);
  const sets = drawing.solids.filter((solid) => solid.material !== 'panel').map((solid) => { const shape = shapeOf(THREE, solid); const plain = shape.index ? shape.toNonIndexed() : shape; return plain.getAttribute('position').array as Float32Array; });
  const all = new Float32Array(sets.reduce((sum, set) => sum + set.length, 0));
  let at = 0;
  for (const set of sets) { all.set(set, at); at += set.length; }
  return all;
}
