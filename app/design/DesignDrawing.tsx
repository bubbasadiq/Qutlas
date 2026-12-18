'use client';

import { useMemo, useState } from 'react';
import type { Design, Vec } from '../../server/src/design.ts';

type View = '3d' | 'front' | 'side';

// Bar sizes are read from the stock id, for example tube-50x50x2 is drawn 50mm wide, so the drawing is to scale.
const barSize = (sectionId: string) => Number(sectionId.split('-')[1]?.split('x')[0]) || 25;

function project(point: Vec, view: View): [number, number] {
  const [x, y, z] = point;
  if (view === 'front') return [x, -y];
  if (view === 'side') return [z, -y];
  return [(x - z) * 0.866, (x + z) * 0.5 - y];
}

function plateCorners(plate: Design['plates'][number]): Vec[] {
  const [x, y, z] = plate.origin;
  const { width: w, height: h } = plate;
  if (plate.plane === 'xy') return [[x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z]];
  if (plate.plane === 'xz') return [[x, y, z], [x + w, y, z], [x + w, y, z + h], [x, y, z + h]];
  return [[x, y, z], [x, y + w, z], [x, y + w, z + h], [x, y, z + h]];
}

const mm = (value: number) => `${Math.round(value).toLocaleString('en-NG')}mm`;

// Draws the design from its own parts list, so what the customer sees is exactly what gets cut.
export default function DesignDrawing({ design, highlight }: { design: Design; highlight: string | null }) {
  const [view, setView] = useState<View>('3d');

  const drawing = useMemo(() => {
    const all: Vec[] = [...design.members.flatMap((member) => [member.from, member.to]), ...design.plates.flatMap(plateCorners)];
    const real = {
      width: Math.max(...all.map((p) => p[0])) - Math.min(...all.map((p) => p[0])),
      height: Math.max(...all.map((p) => p[1])) - Math.min(...all.map((p) => p[1])),
      depth: Math.max(...all.map((p) => p[2])) - Math.min(...all.map((p) => p[2])),
    };
    const points = all.map((p) => project(p, view));
    const minX = Math.min(...points.map((p) => p[0]));
    const maxX = Math.max(...points.map((p) => p[0]));
    const minY = Math.min(...points.map((p) => p[1]));
    const maxY = Math.max(...points.map((p) => p[1]));
    const span = Math.max(maxX - minX, maxY - minY, 200);
    const pad = span * 0.12;
    const text = span / 32;
    return { real, minX, maxX, minY, maxY, span, pad, text, hairline: span / 500 };
  }, [design, view]);

  const { minX, maxX, minY, maxY, pad, text, hairline, real } = drawing;
  const dimensioned = view !== '3d';
  const across = view === 'side' ? real.depth : real.width;
  const viewBox = `${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`;

  // Plates first, then bars sorted back to front, so nearer bars draw over farther ones.
  const members = [...design.members].sort((a, b) => (a.from[2] + a.to[2]) - (b.from[2] + b.to[2]));

  return (
    <figure className="design-drawing">
      <div className="design-views" role="group" aria-label="Drawing view">
        {(['3d', 'front', 'side'] as View[]).map((item) => (
          <button key={item} type="button" aria-pressed={view === item} onClick={() => setView(item)}>{item === '3d' ? '3D' : item === 'front' ? 'Front' : 'Side'}</button>
        ))}
      </div>
      <svg viewBox={viewBox} role="img" aria-label={`${design.title}, ${view === '3d' ? '3D view' : `${view} view`}`}>
        {design.plates.map((plate, index) => {
          const corners = plateCorners(plate).map((p) => project(p, view).join(',')).join(' ');
          const lit = highlight !== null && highlight.split(', ').includes(plate.label);
          return <polygon key={`p${index}`} points={corners} className={lit ? 'design-plate is-lit' : 'design-plate'} strokeWidth={hairline * 1.5} />;
        })}
        {members.map((member, index) => {
          const [x1, y1] = project(member.from, view);
          const [x2, y2] = project(member.to, view);
          const lit = highlight !== null && highlight.split(', ').includes(member.label);
          return <line key={`m${index}`} x1={x1} y1={y1} x2={x2} y2={y2} className={lit ? 'design-bar is-lit' : 'design-bar'} strokeWidth={Math.max(barSize(member.sectionId), hairline * 3)} />;
        })}
        {dimensioned && (
          <g className="design-dims" strokeWidth={hairline}>
            <line x1={minX} y1={maxY + pad * 0.45} x2={maxX} y2={maxY + pad * 0.45} />
            <line x1={minX} y1={maxY + pad * 0.25} x2={minX} y2={maxY + pad * 0.6} />
            <line x1={maxX} y1={maxY + pad * 0.25} x2={maxX} y2={maxY + pad * 0.6} />
            <text x={(minX + maxX) / 2} y={maxY + pad * 0.85} fontSize={text} textAnchor="middle">{mm(across)}</text>
            <line x1={minX - pad * 0.45} y1={minY} x2={minX - pad * 0.45} y2={maxY} />
            <line x1={minX - pad * 0.6} y1={minY} x2={minX - pad * 0.25} y2={minY} />
            <line x1={minX - pad * 0.6} y1={maxY} x2={minX - pad * 0.25} y2={maxY} />
            <text x={minX - pad * 0.62} y={(minY + maxY) / 2} fontSize={text} textAnchor="middle" transform={`rotate(-90 ${minX - pad * 0.62} ${(minY + maxY) / 2})`}>{mm(real.height)}</text>
          </g>
        )}
      </svg>
      <figcaption>{mm(real.width)} wide, {mm(real.height)} high{real.depth > 1 ? `, ${mm(real.depth)} deep` : ''}. Drawn to scale from the parts list.</figcaption>
    </figure>
  );
}
