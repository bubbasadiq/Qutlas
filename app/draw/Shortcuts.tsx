import { groups, type Command } from './commands';
import { Key } from './CommandBar';
import Dialog from './Dialog';

// What the hand does with a key held, which is not a command of its own.
const held: [string, string][] = [
  ['Tap again', 'Choose the piece behind'], ['Double click', 'Work on its edge, or bend it'], ['Right click', 'What can be done to it'], ['Alt and drag', 'Drag out a copy'], ['Shift and drag', 'Straight along one line'], ['Ctrl and drag', 'Move without snapping'],
  ['Arrows', 'Move 5mm, with Shift 50mm'], ['Numbers, Enter', 'Type a length'], ['Enter', 'Do the last thing again'], ['Space and drag', 'Move the page'], ['Two fingers', 'Slide the page'], ['Shift and drag in 3D', 'Slide the view'], ['Pinch, or a mouse wheel', 'Zoom'], ['Esc', 'Let go'],
];
export default function Shortcuts({ all, onClose }: { all: Command[]; onClose: () => void }) {
  return (
    <Dialog title="Keys" onClose={onClose}>
      <div className="draw-keys">
        <section><h3>Any time</h3><dl><div><dt><Key of="Ctrl K" /></dt><dd>Every command</dd></div>{held.map(([key, does]) => <div key={key}><dt>{key}</dt><dd>{does}</dd></div>)}</dl></section>
        {groups.map((group) => { const list = all.filter((one) => one.group === group && one.key); return list.length ? <section key={group}><h3>{group}</h3><dl>{list.map((one) => <div key={one.id}><dt><Key of={one.key} /></dt><dd>{one.words}</dd></div>)}</dl></section> : null; })}
      </div>
    </Dialog>
  );
}
