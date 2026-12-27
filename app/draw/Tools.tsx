'use client';

import { useState } from 'react';
import type { Command } from './commands';
import Icon from './Icon';
import { some, toolGroups, type Tool } from './tool-list';

const pointing = ['select', 'lasso', 'draw', 'trim', 'knife', 'measure', 'dim'];
type Props = { all: () => Command[]; tool: string; onPick: (command: Command) => void; onNeeds: (words: string) => void };
function Tiles({ tools, all: list, tool, onPick, onNeeds }: Props & { tools: Tool[] }) {
  const all = list();
  return <div className="ws-tiles">{tools.map(([id, icon, name, needs]) => {
    const command = all.find((one) => one.id === id);
    const on = id === tool || id === `pen-${tool}`;
    return <button key={id} type="button" aria-pressed={on || undefined} aria-disabled={!command || undefined} data-tool={id} data-tip={command ? `${command.words}${command.key ? `, ${command.key}` : ''}` : needs} onClick={() => (command ? onPick(command) : onNeeds(needs ?? some))}><Icon name={icon} /><span>{name}</span></button>;
  })}</div>;
}
// The strip down the right of the drawing. One group opens at a time, beside it, and stays while it is being used.
export function ToolRail({ onKeys, ...props }: Props & { onKeys: () => void }) {
  const [open, setOpen] = useState('');
  const group = toolGroups.find((one) => one.name === open);
  return (
    <aside className="ws-rail" aria-label="Tools" onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.stopPropagation(); event.preventDefault(); setOpen(''); } }}>
      <div className="ws-rail-list">{toolGroups.map((one) => <button key={one.name} type="button" aria-expanded={open === one.name} data-group={one.name} onClick={() => setOpen(open === one.name ? '' : one.name)}><Icon name={one.icon} /><span>{one.name}</span></button>)}</div>
      <button type="button" className="ws-rail-keys" data-tip="All the keys, ?" onClick={onKeys}><Icon name="keyboard" /><span>Keys</span></button>
      {group && <section className="ws-flyout" aria-label={group.name}><header><h2>{group.name}</h2><button type="button" className="ws-icon" aria-label="Close" onClick={() => setOpen('')}><Icon name="close" /></button></header><Tiles {...props} tools={group.tools} onPick={(command) => { if (pointing.includes(command.id) || command.id.startsWith('pen-')) setOpen(''); props.onPick(command); }} /></section>}
    </aside>
  );
}
// The same tools on a phone, all in one list.
export function ToolList({ onKeys, ...props }: Props & { onKeys: () => void }) {
  const [text, setText] = useState('');
  const wanted = text.trim().toLowerCase();
  const all = props.all();
  const list = toolGroups.map((group) => ({ ...group, tools: group.tools.filter(([id, , name]) => !wanted || `${name} ${group.name} ${all.find((one) => one.id === id)?.words ?? ''} ${all.find((one) => one.id === id)?.also ?? ''}`.toLowerCase().includes(wanted)) })).filter(({ tools }) => tools.length);
  return (
    <div className="ws-panel-body ws-tools">
      <div className="ws-search"><input type="search" value={text} placeholder="Find a tool" aria-label="Find a tool" onChange={(event) => setText(event.target.value)} /></div>
      {list.map((group) => <section key={group.name}><h3>{group.name}</h3><Tiles {...props} tools={group.tools} /></section>)}
      {!list.length && <p className="ws-quiet">Nothing called that.</p>}
      <button type="button" className="text-button" onClick={onKeys}>All the keys</button>
    </div>
  );
}
