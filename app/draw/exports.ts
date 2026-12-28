import { to3mf, toGlb, toObj } from '../lib/draw/solids3d';
import type { Art } from '../lib/draw/art';
import { askKernel } from './ask-kernel';
import type { Mesh } from '../lib/draw/kernel';
import type { Drawing } from '../lib/draw/models';

// The drawing as a picture, for a chat or a report.
export function pngOf(art: Art[], title: string, size: string): Uint8Array | null {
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
  // Not toBlob, which waits for the page to be idle and can take seconds beside a 3D view.
  return Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), (letter) => letter.charCodeAt(0));
}

// A closed solid for a 3D printer or a scale model. In millimetres.
export function toStl({ points, triangles }: Mesh): Uint8Array {
  const count = triangles.length / 3;
  const file = new DataView(new ArrayBuffer(84 + count * 50));
  file.setUint32(80, count, true);
  // Each triangle starts with its direction, left at zero, which every reader works out for itself.
  triangles.forEach((corner, i) => { for (let k = 0; k < 3; k += 1) file.setFloat32(96 + Math.floor(i / 3) * 50 + (i % 3) * 12 + k * 4, points[corner * 3 + k], true); });
  return new Uint8Array(file.buffer);
}

// The 3D files that keep each piece apart.
export async function skinned(drawing: Drawing, kind: '3mf' | 'glb' | 'obj', title: string): Promise<Uint8Array | string | null> {
  const skins = await askKernel('skins', drawing);
  return skins && (kind === '3mf' ? to3mf(skins, title) : kind === 'glb' ? toGlb(skins) : toObj(skins));
}

// The whole drawing as one, standing up. Null if the kernel cannot be reached.
export async function stlOf(drawing: Drawing): Promise<Uint8Array | null> {
  const one = await askKernel('joined', drawing);
  return one && toStl({ ...one, points: one.points.map((_, i, all) => (i % 3 === 0 ? all[i] : i % 3 === 1 ? -all[i + 1] : all[i - 1])) });
}
