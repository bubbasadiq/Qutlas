import type { Art, Box } from '../lib/draw/art';

// Draws a list of lines, shapes and words. The PDF is made from the same list.
export default function Picture({ art, box, label }: { art: Art[]; box: Box; label?: string }) {
  return (
    <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {art.map((item, index) => {
        if (item.k === 'circle') return <circle key={index} cx={item.x} cy={item.y} r={item.r} fill={item.fill ?? 'none'} stroke={item.stroke} strokeWidth={item.w} />;
        if (item.k === 'text') return <text key={index} x={item.x} y={item.y} fontSize={item.size} fill={item.fill} fontWeight={item.bold ? 650 : 500} textAnchor={item.anchor} transform={item.turn ? `rotate(-90 ${item.x} ${item.y})` : undefined}>{item.s}</text>;
        if (item.k === 'path') return <path key={index} d={item.loops.map((loop) => `M${loop.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`).join('')} fill={item.fill ?? 'none'} fillRule="evenodd" stroke={item.stroke} strokeWidth={item.w} strokeLinejoin="round" />;
        const d = `M${item.pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}${item.open ? '' : 'Z'}`;
        return <path key={index} d={d} fill={item.fill ?? 'none'} stroke={item.stroke} strokeWidth={item.w} strokeLinejoin="round" strokeDasharray={item.dash ? '2 1.4' : undefined} />;
      })}
    </svg>
  );
}
