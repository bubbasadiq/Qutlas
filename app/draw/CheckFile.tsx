'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Checked } from '../lib/draw/kernel';
import { stuff } from '../lib/draw/stuff';
import { askKernel } from './ask-kernel';
import Dialog from './Dialog';
import { toStl } from './exports';
import { weightOf } from './Materials';
import { save } from './save';

// Someone's own 3D file: closed up if it was broken, measured, and weighed in each material.
export default function CheckFile({ file, onClose }: { file: File; onClose: () => void }) {
  const [found, setFound] = useState<Checked | null | undefined>(undefined);
  useEffect(() => { let gone = false; void file.arrayBuffer().then((bytes) => askKernel('file', bytes)).catch(() => null).then((one) => { if (!gone) setFound(one); }); return () => { gone = true; }; }, [file]);
  const name = file.name.replace(/\.stl$/i, '');
  const size = found?.span.map((n) => Math.round(n * 10) / 10).join(' x ');
  return (
    <Dialog title={name} onClose={onClose}>
      {found === undefined ? <p role="status">Measuring it.</p> : !found ? <p role="alert">We could not make a solid out of that file.</p> : <>
        <p role="status">{size}mm. {found.gaps ? `It had ${found.gaps} ${found.gaps === 1 ? 'gap' : 'gaps'}. We closed ${found.gaps === 1 ? 'it' : 'them'}.` : 'It is one closed solid.'}</p>
        <table className="draw-weights"><tbody>{Object.values(stuff).map((one) => <tr key={one.name}><th scope="row">{one.name}</th><td>{weightOf((found.cm3 * one.kgPerM3) / 1e6)}</td></tr>)}</tbody></table>
        <div className="draw-dialog-acts">
          <Link className="primary-button" href={`/project?brief=${encodeURIComponent(`${name}, ${size}mm. I have a 3D file to send.`)}`}>Get a price</Link>
          <button type="button" className="secondary-button" onClick={() => save(`${name} ${found.gaps ? 'closed' : 'checked'}.stl`, toStl(found.mesh), 'model/stl')}>Save the {found.gaps ? 'closed' : 'checked'} file</button>
        </div>
      </>}
    </Dialog>
  );
}
