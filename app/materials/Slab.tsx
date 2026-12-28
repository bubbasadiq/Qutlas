import { boardsOf, clears, isMetal, isTimber, stones, stuff, type Stuff } from '../lib/draw/stuff';

const grain = (id: Stuff) => (isMetal(id) ? 'steel' : isTimber(id) ? 'wood' : boardsOf.includes(id) ? (id === 'plywood' ? 'wood-plywood' : id === 'wood' ? 'wood-board' : '') : stones.includes(id) ? 'granite' : '');

// A piece of the material: its own colour, with the grain of its kind laid over it.
export default function Slab({ id, className = '' }: { id: Stuff; className?: string }) {
  const { tones, look } = stuff[id];
  const image = grain(id);
  const over = id === 'mdf' ? 'none' : image ? `url(/images/${image}.webp)` : clears.includes(id) ? `linear-gradient(125deg, #fff 0 30%, transparent 30% 42%, #ffffffb0 42% 50%, transparent 50%)` : 'repeating-linear-gradient(0deg, #0000 0 5px, #00000012 5px 6px)';
  return <span className={`stuff-slab ${className}`} style={{ backgroundColor: isMetal(id) ? tones[0] : look.color, backgroundImage: over, backgroundBlendMode: isMetal(id) ? 'multiply' : image ? 'soft-light' : 'normal' }} aria-hidden="true" />;
}
