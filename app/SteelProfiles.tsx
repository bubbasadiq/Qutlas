import Link from 'next/link';

// Real cross-sections, all drawn at one scale: 1.6 units to the millimetre.
const s = 1.6;
const ring = (w: number, h: number, t: number, r: number) => {
  const box = (x: number, y: number, bw: number, bh: number, br: number) => `M${x + br} ${y}h${bw - 2 * br}a${br} ${br} 0 0 1 ${br} ${br}v${bh - 2 * br}a${br} ${br} 0 0 1 ${-br} ${br}h${-(bw - 2 * br)}a${br} ${br} 0 0 1 ${-br} ${-br}v${-(bh - 2 * br)}a${br} ${br} 0 0 1 ${br} ${-br}z`;
  return box(0, 0, w, h, r) + box(t, t, w - 2 * t, h - 2 * t, Math.max(1, r - t));
};

const profiles = [
  { name: 'Sheet and plate', size: '1 to 12 mm thick', kind: 'sheet', w: 110 * s, h: 6 * s, path: `M0 0h${110 * s}v${6 * s}h${-110 * s}z` },
  { name: 'Flat bar', size: '25 to 100 mm wide', kind: 'flat', w: 50 * s, h: 6 * s, path: `M0 0h${50 * s}v${6 * s}h${-50 * s}z` },
  { name: 'Angle', size: '25 to 75 mm', kind: 'angle', w: 75 * s, h: 75 * s, path: `M0 0h${6 * s}v${63 * s}a${6 * s} ${6 * s} 0 0 0 ${6 * s} ${6 * s}h${63 * s}v${6 * s}h${-75 * s}z` },
  { name: 'Square and rectangular tube', size: '20 to 100 mm', kind: 'tube', w: 75 * s, h: 75 * s, path: ring(75 * s, 75 * s, 3 * s, 7 * s) },
  { name: 'Round pipe', size: '21 to 89 mm', kind: 'pipe', w: 76.1 * s, h: 76.1 * s, path: ring(76.1 * s, 76.1 * s, 3 * s, 38 * s) },
];

export default function SteelProfiles() {
  return (
    <ul className="profiles">
      {profiles.map((item) => (
        <li key={item.kind}>
          <Link href={`/materials/steel?kind=${item.kind}`}>
            <svg viewBox={`-2 -2 ${item.w + 4} ${item.h + 4}`} width={item.w + 4} height={item.h + 4} aria-hidden="true"><path d={item.path} fillRule="evenodd" /></svg>
            <strong>{item.name}</strong>
            <span>{item.size}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
