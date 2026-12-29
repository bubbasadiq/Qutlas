'use client';

import { useState } from 'react';
import { shapingOf } from '../../../lib/draw/passport';
import { stuff, type Stuff } from '../../../lib/draw/stuff';

// What the workshop needs at each thickness it comes in.
export default function Shaping({ id }: { id: Stuff }) {
  const { sheet } = stuff[id];
  const [t, setT] = useState(sheet.find((one) => one >= 3) ?? sheet[0]);
  return (
    <section>
      <div className="passport-thick"><h2>Our workshop rules</h2><label>In <select value={t} onChange={(event) => setT(Number(event.target.value))}>{sheet.map((one) => <option key={one} value={one}>{one}mm</option>)}</select></label></div>
      <dl aria-live="polite">{shapingOf(id, t).map(([name, say]) => <div key={name}><dt>{name}</dt><dd>{say}</dd></div>)}</dl>
    </section>
  );
}
