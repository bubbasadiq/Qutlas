import Dialog from './Dialog';

const keys: [string, string][] = [
  ['V', 'Select'], ['P', 'Draw'], ['A', 'Add a shape'], ['M', 'Measure'], ['C', 'Comment'], ['/', 'Say a change'],
  ['Ctrl Z', 'Undo'], ['Ctrl Shift Z', 'Redo'], ['Ctrl C, Ctrl V', 'Copy and paste, into any drawing'], ['Ctrl D', 'Copy beside it'], ['Ctrl A', 'Select everything'], ['Delete', 'Remove'],
  ['Alt and drag', 'Drag out a copy'], ['Shift and drag', 'Straight along one line'], ['Ctrl and drag', 'Move without snapping'], ['Arrows', 'Move 5mm, with Shift 50mm'], ['Numbers, Enter', 'Type a length'],
  ['Space and drag', 'Move the page'], ['Ctrl and scroll', 'Zoom'], ['Shift 1', 'See it all'], ['Shift 2', 'See what is chosen'], ['Esc', 'Let go'],
];
export default function Shortcuts({ onClose }: { onClose: () => void }) {
  return <Dialog title="Keys" onClose={onClose}><dl className="draw-keys">{keys.map(([key, does]) => <div key={key}><dt>{key}</dt><dd>{does}</dd></div>)}</dl></Dialog>;
}
