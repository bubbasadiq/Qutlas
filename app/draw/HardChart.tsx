import { hardness, heats, plain, rangeOf, type Steel } from '../lib/draw/program';

// What we say, as a line in its range, and what was measured, as dots.
export default function HardChart({ steel, at, small }: { steel: Steel; at?: number; small?: boolean }) {
  const [W, H, left, bottom] = [small ? 320 : 520, small ? 190 : 230, 38, 24];
  const x = (heat: number) => left + ((heat - 190) / 530) * (W - left - 8);
  const y = (hb: number) => 8 + ((720 - hb) / 640) * (H - bottom - 8);
  const steps = Array.from({ length: 26 }, (_, i) => 204 + i * 20);
  const line = (pick: (heat: number) => number) => steps.map((heat) => `${x(heat).toFixed(1)} ${y(pick(heat)).toFixed(1)}`);
  return (
    <svg className="hard-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Hardness of ${steel.id} steel after heating to between 204 and 704 degrees: what we say, and what was measured`}>
      {[200, 400, 600].map((hb) => <g key={hb}><line className="is-grid" x1={left} x2={W - 8} y1={y(hb)} y2={y(hb)} /><text x={left - 8} y={y(hb) + 4} textAnchor="end">{hb}</text></g>)}
      {[200, 300, 400, 500, 600, 700].map((heat) => <text key={heat} x={x(heat)} y={H - 6} textAnchor="middle">{heat}{heat === 700 ? '°C' : ''}</text>)}
      <path className="is-range" d={`M${line((heat) => rangeOf(steel, heat)[0]).join('L')}L${line((heat) => rangeOf(steel, heat)[1]).reverse().join('L')}Z`} />
      <path className="is-said" d={`M${line((heat) => hardness(steel, heat)).join('L')}`} />
      <line className="is-plain" x1={left} x2={W - 8} y1={y(plain)} y2={y(plain)} /><text x={W - 8} y={y(plain) - 5} textAnchor="end">Mild steel</text>
      {steel.hard.map((hb, i) => hb !== null && <circle key={i} cx={x(heats[i])} cy={y(hb)} r={small ? 2.8 : 3.4} />)}
      {at !== undefined && <><line className="is-at" x1={x(at)} x2={x(at)} y1={8} y2={H - bottom} /><circle className="is-at" cx={x(at)} cy={y(hardness(steel, at))} r={6} /></>}
    </svg>
  );
}
