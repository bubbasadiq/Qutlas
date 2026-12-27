'use client';

import { useState } from 'react';
import type { Command } from './commands';
import { Key } from './CommandBar';

// Everything that can be put in the drawing. The same commands the keys and the command bar use, so they never disagree.
export default function Adds({ all, mine, onPick, onMine }: { all: Command[]; mine: string[]; onPick: (command: Command) => void; onMine: (name: string) => void }) {
  const [text, setText] = useState('');
  const wanted = text.trim().toLowerCase();
  const has = (words: string) => !wanted || words.toLowerCase().includes(wanted);
  const list = all.filter((one) => one.group === 'Add' && !['mine'].includes(one.id) && has(`${one.words} ${one.also ?? ''}`));
  const own = mine.filter(has);
  return (
    <div className="ws-panel-body">
      <div className="ws-search"><input type="search" value={text} placeholder="Find something to add" aria-label="Find something to add" onChange={(event) => setText(event.target.value)} /></div>
      <div className="ws-adds">
        {own.length > 0 && <section><h3>Your parts</h3><ul>{own.map((name) => <li key={name}><button type="button" onClick={() => onMine(name)}>{name}</button></li>)}</ul></section>}
        {list.length > 0 && <section>{own.length > 0 && <h3>Everything else</h3>}<ul>{list.map((one) => <li key={one.id}><button type="button" onClick={() => onPick(one)}>{one.words}<Key of={one.key} /></button></li>)}</ul></section>}
      </div>
      {!list.length && !own.length && <p className="ws-quiet">Nothing called that.</p>}
    </div>
  );
}
