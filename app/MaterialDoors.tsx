import Link from 'next/link';

const doors = [
  { id: 'steel', name: 'Steel', href: '/materials/steel' },
  { id: 'wood', name: 'Wood', href: '/materials/wood' },
  { id: 'granite', name: 'Granite', href: '/materials/granite' },
  { id: 'mixed', name: 'Not sure', href: '/project' },
];

// Three slabs of the real thing, and one for people who have not chosen. Each one opens its own page.
export default function MaterialDoors() {
  return (
    <ul className="doors">
      {doors.map((door) => <li key={door.id}><Link className={`slab slab-${door.id}`} href={door.href}><strong>{door.name}</strong></Link></li>)}
    </ul>
  );
}
