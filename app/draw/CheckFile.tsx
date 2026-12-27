'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { Checked } from '../lib/draw/kernel';
import type { Drawing, Solid } from '../lib/draw/models';
import { stuff } from '../lib/draw/stuff';
import { askKernel } from './ask-kernel';
import Dialog from './Dialog';
import { toStl } from './exports';
import { weightOf } from './Materials';
import Model3D from './Model3D';
import { save } from './save';

type Found = { parts: Checked[]; span: number[]; cm3: number; gaps: number };
type Read = { success: boolean; meshes: { attributes: { position: { array: number[] } }; index: { array: number[] } }[] };
// Each solid in a STEP file as a plain mesh. The reader is large, so it is only fetched for this.
const readStep = (bytes: ArrayBuffer) => new Promise<ArrayBuffer[]>((done, failed) => {
  const reader = new Worker('/occt/occt-import-js-worker.js');
  const end = window.setTimeout(() => { reader.terminate(); failed(); }, 90000);
  reader.onerror = () => { window.clearTimeout(end); reader.terminate(); failed(); };
  reader.onmessage = ({ data }: MessageEvent<Read>) => {
    window.clearTimeout(end);
    reader.terminate();
    if (!data.success || !data.meshes.length) { failed(); return; }
    done(data.meshes.map(({ attributes, index }) => toStl({ points: Float64Array.from(attributes.position.array), triangles: Uint32Array.from(index.array) }).buffer as ArrayBuffer));
  };
  reader.postMessage({ format: 'step', buffer: new Uint8Array(bytes), params: { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.0005, angularDeflection: 0.2 } });
});
async function measure(file: File): Promise<Found | null> {
  const bytes = await file.arrayBuffer();
  const parts: Checked[] = [];
  for (const one of /\.ste?p$/i.test(file.name) ? await readStep(bytes) : [bytes]) { const found = await askKernel('file', one); if (found) parts.push(found); }
  if (!parts.length) return null;
  const reach = [0, 1, 2].map((k) => { let [lo, hi] = [Infinity, -Infinity]; for (const { mesh } of parts) for (let i = k; i < mesh.points.length; i += 3) { lo = Math.min(lo, mesh.points[i]); hi = Math.max(hi, mesh.points[i]); } return hi - lo; });
  return { parts, span: reach, cm3: parts.reduce((sum, one) => sum + one.cm3, 0), gaps: parts.reduce((sum, one) => sum + one.gaps, 0) };
}

// Someone's own 3D file: closed up if it was broken, shown, measured, and weighed in each material.
export default function CheckFile({ file, onClose }: { file: File; onClose: () => void }) {
  const [found, setFound] = useState<Found | null | undefined>(undefined);
  useEffect(() => { let gone = false; void measure(file).catch(() => null).then((one) => { if (!gone) setFound(one); }); return () => { gone = true; }; }, [file]);
  const step = /\.ste?p$/i.test(file.name);
  const name = file.name.replace(/\.\w+$/i, '');
  const size = found?.span.map((n) => Math.round(n * 10) / 10).join(' x ');
  const seen = useMemo((): Drawing | null => found ? { pieces: [], checks: [], engineer: '', span: [0, 0, 0], parts: [], loose: [], missed: [], solids: found.parts.map(({ mesh }, i): Solid => { // files stand on their z, the drawing on its y
    const points = Array.from(mesh.points, (_, k) => (k % 3 === 0 ? mesh.points[k] : k % 3 === 1 ? mesh.points[k + 1] : mesh.points[k - 1]));
    return { label: name, material: 'steel', at: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], w: [0, 0, 1], part: String(i), made: { points, faces: Array.from({ length: mesh.triangles.length / 3 }, (__, k) => [mesh.triangles[k * 3], mesh.triangles[k * 3 + 1], mesh.triangles[k * 3 + 2]]) } };
  }) } : null, [found, name]);
  const whole = () => { const points: number[] = []; const triangles: number[] = []; for (const { mesh } of found!.parts) { const from = points.length / 3; for (const n of mesh.points) points.push(n); for (const i of mesh.triangles) triangles.push(from + i); } return toStl({ points: Float64Array.from(points), triangles: Uint32Array.from(triangles) }); };
  return (
    <Dialog title={name} onClose={onClose}>
      {found === undefined ? <p role="status">Measuring it.</p> : !found ? <p role="alert">We could not make a solid out of that file.</p> : <>
        {seen && <div className="draw-file-3d"><Model3D drawing={seen} name={name} shape={name} picked={[]} apart={false} slice={null} handles={[]} onPick={() => {}} onEdit={() => {}} onMenu={() => {}} onMoved={() => {}} onPull={() => {}} onPulled={() => {}}>{null}</Model3D></div>}
        <p role="status">{size}mm. {found.gaps ? `It had ${found.gaps} ${found.gaps === 1 ? 'gap' : 'gaps'}. We closed ${found.gaps === 1 ? 'it' : 'them'}.` : found.parts.length > 1 ? `${found.parts.length} closed solids.` : 'It is one closed solid.'}</p>
        <table className="draw-weights"><tbody>{Object.values(stuff).map((one) => <tr key={one.name}><th scope="row">{one.name}</th><td>{weightOf((found.cm3 * one.kgPerM3) / 1e6)}</td></tr>)}</tbody></table>
        <div className="draw-dialog-acts">
          <Link className="primary-button" href={`/project?brief=${encodeURIComponent(`${name}, ${size}mm. I have a 3D file to send.`)}`}>Get a price</Link>
          <button type="button" className="secondary-button" onClick={() => save(`${name} ${found.gaps ? 'closed' : 'checked'}.stl`, whole(), 'model/stl')}>{step ? 'Save it for 3D print' : `Save the ${found.gaps ? 'closed' : 'checked'} file`}</button>
        </div>
      </>}
    </Dialog>
  );
}
