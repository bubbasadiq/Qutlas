'use client';

import { ChangeEvent, PointerEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { plainView } from '../lib/draw/art';
import { addThing, asItem, gapsOf, itemOf, itemRect, partRects, remove, repeat, setItem, setMove, shift, wholeRect, type NewThing, type Rect } from '../lib/draw/edit';
import { cornersOf, shapeNames, worldAt, ways, type Drawing, type Edits, type Item, type ShapeItem, type Solid, type Vec, type View } from '../lib/draw/models';
import { areaOf, boxOf, shapeList, shapeOutline, turned, type Loop, type ShapeName } from '../lib/draw/shapes';
import { trace, type Trace } from '../lib/draw/trace';

type Look = { x: number; y: number; k: number }; // the middle of the screen in mm, and mm for each dot
type Guide = { x?: number; y?: number };
type Drag =
  | { kind: 'move'; from: [number, number]; base: Edits; rect: Rect; others: Rect[]; ids: string[]; started: boolean }
  | { kind: 'size'; from: [number, number]; base: Edits; id: string; sx: number; sy: number; rect: Rect; others: Rect[]; started: boolean }
  | { kind: 'turn'; base: Edits; id: string; started: boolean }
  | { kind: 'box'; from: [number, number]; to: [number, number]; keep: string[] }
  | { kind: 'pan'; at: [number, number]; look: Look; moved: boolean };

const viewNames: Record<View, string> = { front: 'Front', side: 'Side', top: 'Above' };
const pathOf = (loops: Loop[]) => loops.map((loop) => `M${loop.map(([x, y]) => `${x.toFixed(1)} ${(-y).toFixed(1)}`).join('L')}Z`).join('');

// What a piece looks like from here, to tap on and to light up.
function shadow(solid: Solid, view: View): Loop[] {
  const { across, up, into } = ways[view];
  const { at, u, v, w } = solid;
  if (Math.abs(w[into]) > 0.99 * Math.hypot(...w)) {
    const [U, V] = [u, v].map((side) => side.map((n) => n / Math.hypot(...side)));
    return [solid.face ?? ([[0, 0], [Math.hypot(...u), 0], [Math.hypot(...u), Math.hypot(...v)], [0, Math.hypot(...v)]] as Loop), ...(solid.inner ?? [])].map((loop) => loop.map(([x, y]) => [at[across] + U[across] * x + V[across] * y, at[up] + U[up] * x + V[up] * y]));
  }
  const points = cornersOf(solid).map((p): [number, number] => [p[across], p[up]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Loop) => { const out: Loop = []; for (const p of list) { while (out.length > 1) { const [a, b] = [out[out.length - 2], out[out.length - 1]]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; out.pop(); } out.push(p); } return out.slice(0, -1); };
  return [[...half(points), ...half([...points].reverse())]];
}

export default function Editor({ drawing, edits, view, setView, chosen, setChosen, onChange, mark, full, onFull, widest }: {
  drawing: Drawing; edits: Edits; view: View; setView: (view: View) => void; chosen: string[]; setChosen: (ids: string[]) => void;
  onChange: (edits: Edits, remember?: boolean) => void; mark: () => void; full: boolean; onFull: () => void; widest: { d: number; x: number; y: number } | null;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [area, setArea] = useState<[number, number]>([0, 0]);
  const [look, setLook] = useState<Look | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [open, setOpen] = useState<'' | 'shapes' | 'letters'>('');
  const fingers = useRef(new Map<number, [number, number]>());
  const before = useRef<string[]>(chosen); // what was chosen when the first finger went down
  const pinch = useRef<{ gap: number; look: Look; at: [number, number] } | null>(null);

  const whole = useMemo(() => wholeRect(drawing, view), [drawing, view]);
  const rects = useMemo(() => partRects(drawing, view), [drawing, view]);
  const art = useMemo(() => plainView(drawing, view), [drawing, view]);
  const cuts = useMemo(() => (edits.items ?? []).filter((item): item is ShapeItem => item.type === 'shape' && Boolean(item.cut)), [edits]);
  const shadows = useMemo(() => {
    const { into } = ways[view];
    const depth = (solid: Solid) => { const all = cornersOf(solid).map((p) => p[into]); return view === 'front' ? -Math.min(...all) : Math.max(...all); };
    return drawing.solids.filter((solid) => solid.part).map((solid) => { const loops = shadow(solid, view); return { id: solid.part!, d: pathOf(loops), depth: depth(solid), size: Math.abs(areaOf(loops[0])) }; }).sort((a, b) => a.depth - b.depth || b.size - a.size);
  }, [drawing, view]);
  const rectFor = useCallback((id: string): Rect | null => { const item = itemOf(edits, id); return rects.get(id) ?? (item ? itemRect(item, view) : null); }, [edits, rects, view]);

  const fit = useCallback((size = area) => {
    if (!size[0]) return;
    // Clear of the bars along the top and bottom.
    const [side, top, low] = size[0] < 500 ? [28, 76, 96] : [56, 84, 104];
    const k = Math.max(whole.w / Math.max(60, size[0] - side * 2), whole.h / Math.max(60, size[1] - top - low), 0.05);
    setLook({ k, x: whole.x + whole.w / 2, y: whole.y + whole.h / 2 - ((low - top) / 2) * k });
  }, [area, whole]);
  const fitNow = useRef(fit);
  useEffect(() => { fitNow.current = fit; });
  useEffect(() => {
    const element = svg.current!;
    const watch = new ResizeObserver(() => { const size: [number, number] = [element.clientWidth, element.clientHeight]; setArea(size); fitNow.current(size); });
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  useEffect(() => { fitNow.current(); }, [view]);
  // Ctrl or a pinch on a trackpad zooms. In full screen the wheel always does.
  useEffect(() => {
    const element = svg.current!;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey && !full) return;
      event.preventDefault();
      const box = element.getBoundingClientRect();
      zoom(Math.exp(event.deltaY * (event.ctrlKey ? 0.01 : 0.0016)), event.clientX - box.left, event.clientY - box.top);
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  });

  const zoom = (by: number, px = area[0] / 2, py = area[1] / 2) => setLook((now) => {
    if (!now) return now;
    const k = Math.min(20, Math.max(0.05, now.k * by));
    const [dx, dy] = [px - area[0] / 2, py - area[1] / 2];
    return { k, x: now.x + dx * (now.k - k), y: now.y - dy * (now.k - k) };
  });
  const k = look?.k ?? 1;
  const at = (event: { clientX: number; clientY: number }): [number, number] => { const box = svg.current!.getBoundingClientRect(); return [look!.x + (event.clientX - box.left - area[0] / 2) * k, look!.y - (event.clientY - box.top - area[1] / 2) * k]; };

  // Pulls an edge onto the nearest edge or middle of something else, else onto whole steps.
  const snap = (edges: number[], stops: number[], loose: boolean): { by: number; to?: number } => {
    let best: { by: number; to?: number } | null = null;
    if (!loose) for (const edge of edges) for (const stop of stops) { const by = stop - edge; if (Math.abs(by) < 7 * k && (!best || Math.abs(by) < Math.abs(best.by))) best = { by, to: stop }; }
    if (best) return best;
    const step = loose ? 1 : k < 0.5 ? 1 : 5;
    return { by: Math.round(edges[0] / step) * step - edges[0] };
  };
  const stopsOf = (others: Rect[], axis: 'x' | 'y') => { const size = axis === 'x' ? 'w' : 'h'; return [whole, ...others].flatMap((rect) => [rect[axis], rect[axis] + rect[size], rect[axis] + rect[size] / 2]); };

  const down = (event: PointerEvent<SVGSVGElement>) => {
    if (!look) return;
    setOpen('');
    (document.activeElement as HTMLElement | null)?.blur?.();
    svg.current!.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    fingers.current.set(event.pointerId, [event.clientX, event.clientY]);
    if (fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()];
      pinch.current = { gap: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, look, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      if (drag && !('started' in drag && drag.started)) setChosen(before.current);
      setDrag(null);
      return;
    }
    before.current = chosen;
    const from = at(event);
    const target = event.target as Element;
    const handle = target.getAttribute('data-handle');
    const others = (ids: string[]) => [...rects].filter(([id]) => !ids.includes(id)).map(([, rect]) => rect);
    if (handle && chosen.length === 1) {
      const rect = rectFor(chosen[0])!;
      if (handle === 'turn') setDrag({ kind: 'turn', base: edits, id: chosen[0], started: false });
      else { const [sx, sy] = handle.split(',').map(Number); setDrag({ kind: 'size', from, base: edits, id: chosen[0], sx, sy, rect, others: others(chosen), started: false }); }
      return;
    }
    if (event.button === 1) { setDrag({ kind: 'pan', at: [event.clientX, event.clientY], look, moved: false }); return; }
    const id = target.getAttribute('data-part');
    if (id) {
      const ids = event.shiftKey ? (chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id]) : chosen.includes(id) ? chosen : [id];
      setChosen(ids);
      const list = ids.map(rectFor).filter((rect): rect is Rect => Boolean(rect));
      if (!list.length) return;
      const x = Math.min(...list.map((rect) => rect.x));
      const y = Math.min(...list.map((rect) => rect.y));
      const rect = { x, y, w: Math.max(...list.map((item) => item.x + item.w)) - x, h: Math.max(...list.map((item) => item.y + item.h)) - y, near: 0, far: 0 };
      setDrag({ kind: 'move', from, base: edits, rect, others: others(ids), ids, started: false });
    } else if (event.pointerType === 'mouse') setDrag({ kind: 'box', from, to: from, keep: event.shiftKey ? chosen : [] });
    else setDrag({ kind: 'pan', at: [event.clientX, event.clientY], look, moved: false });
  };

  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (fingers.current.has(event.pointerId)) fingers.current.set(event.pointerId, [event.clientX, event.clientY]);
    if (pinch.current && fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()];
      const start = pinch.current;
      const next = Math.min(20, Math.max(0.05, (start.look.k * start.gap) / (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1)));
      const box = svg.current!.getBoundingClientRect();
      const [px, py] = [start.at[0] - box.left - area[0] / 2, start.at[1] - box.top - area[1] / 2];
      const [qx, qy] = [(a[0] + b[0]) / 2 - box.left - area[0] / 2, (a[1] + b[1]) / 2 - box.top - area[1] / 2];
      setLook({ k: next, x: start.look.x + px * start.look.k - qx * next, y: start.look.y - py * start.look.k + qy * next });
      return;
    }
    if (!drag || !look) return;
    const begin = () => { if (!('started' in drag) || drag.started) return; mark(); setDrag({ ...drag, started: true }); };
    if (drag.kind === 'pan') { setLook({ ...drag.look, x: drag.look.x - (event.clientX - drag.at[0]) * k, y: drag.look.y + (event.clientY - drag.at[1]) * k }); if (!drag.moved && Math.hypot(event.clientX - drag.at[0], event.clientY - drag.at[1]) > 5) setDrag({ ...drag, moved: true }); return; }
    const [x, y] = at(event);
    if (drag.kind === 'box') { setDrag({ ...drag, to: [x, y] }); return; }
    if (drag.kind === 'turn') {
      const item = itemOf(drag.base, drag.id)!;
      const { across, up } = ways[item.view];
      const middle = worldAt(item, 0, 0);
      const raw = (Math.atan2(y - middle[up], x - middle[across]) * 180) / Math.PI - 90;
      const near = Math.round(raw / 15) * 15;
      begin();
      onChange(setItem(drag.base, drag.id, { turn: ((Math.round(Math.abs(raw - near) < 4 ? near : raw) % 360) + 360) % 360 }), false);
      return;
    }
    let dx = x - drag.from[0];
    let dy = y - drag.from[1];
    if (!drag.started && Math.hypot(dx, dy) < 4 * k) return;
    begin();
    const stopsX = stopsOf(drag.others, 'x');
    const stopsY = stopsOf(drag.others, 'y');
    if (drag.kind === 'move') {
      if (event.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const r = drag.rect;
      // Going straight across or up is what people mean most of the time, so a small drift the other way is ignored.
      const sx = !event.altKey && Math.abs(dx) < 6 * k && Math.abs(dy) > Math.abs(dx) ? { by: -dx, to: undefined } : snap([r.x + dx, r.x + r.w + dx, r.x + r.w / 2 + dx], stopsX, event.altKey);
      const sy = !event.altKey && Math.abs(dy) < 6 * k && Math.abs(dx) > Math.abs(dy) ? { by: -dy, to: undefined } : snap([r.y + dy, r.y + r.h + dy, r.y + r.h / 2 + dy], stopsY, event.altKey);
      const still = event.shiftKey;
      setGuides([...(sx.to !== undefined && !(still && dx === 0) ? [{ x: sx.to }] : []), ...(sy.to !== undefined && !(still && dy === 0) ? [{ y: sy.to }] : [])]);
      onChange(shift(drag.base, drag.ids, view, still && dx === 0 ? 0 : dx + sx.by, still && dy === 0 ? 0 : dy + sy.by), false);
      return;
    }
    // Stretching: the far side stays where it is.
    const { rect: r, sx, sy, id } = drag;
    const item = itemOf(drag.base, id);
    const plain = !((item?.turn ?? 0) % 90);
    const gx = sx && plain ? snap([(sx > 0 ? r.x + r.w : r.x) + dx], stopsX, event.altKey) : { by: 0, to: undefined };
    const gy = sy && plain ? snap([(sy > 0 ? r.y + r.h : r.y) + dy], stopsY, event.altKey) : { by: 0, to: undefined };
    setGuides([...(gx.to !== undefined ? [{ x: gx.to }] : []), ...(gy.to !== undefined ? [{ y: gy.to }] : [])]);
    onChange(stretched(drag.base, drawing, id, view, sx, sy, dx + gx.by, dy + gy.by, event.shiftKey, r), false);
  };

  const up = (event: PointerEvent<SVGSVGElement>) => {
    fingers.current.delete(event.pointerId);
    if (fingers.current.size < 2) pinch.current = null;
    if (drag?.kind === 'pan' && !drag.moved && event.button !== 1) setChosen([]);
    if (drag?.kind === 'box') {
      const [x0, x1] = [Math.min(drag.from[0], drag.to[0]), Math.max(drag.from[0], drag.to[0])];
      const [y0, y1] = [Math.min(drag.from[1], drag.to[1]), Math.max(drag.from[1], drag.to[1])];
      const small = Math.hypot(x1 - x0, y1 - y0) < 4 * k;
      setChosen(small ? drag.keep : [...new Set([...drag.keep, ...[...rects, ...cuts.map((item): [string, Rect] => [item.id, itemRect(item, view)])].filter(([, r]) => r.x >= x0 && r.x + r.w <= x1 && r.y >= y0 && r.y + r.h <= y1).map(([id]) => id)])]);
    }
    setDrag(null);
    setGuides([]);
  };

  const keys = (event: React.KeyboardEvent) => {
    if ((event.target as Element).closest('input,select,textarea')) return;
    const by = event.shiftKey ? 50 : 5;
    const step = ({ ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] } as Record<string, [number, number]>)[event.key];
    if (step && chosen.length) { event.preventDefault(); onChange(shift(edits, chosen, view, ...step)); }
    else if ((event.key === 'Delete' || event.key === 'Backspace') && chosen.length) { event.preventDefault(); onChange(remove(edits, chosen)); setChosen([]); }
    else if (event.key === 'Escape') setChosen([]);
    else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd' && chosen.length) { event.preventDefault(); const made = repeat(edits, drawing, chosen, view, 1, 40, 0); onChange(made.edits); setChosen(made.ids); }
    else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') { event.preventDefault(); setChosen([...rects.keys()]); }
  };

  const put = (thing: NewThing) => {
    // Into the middle of what is on screen, so it lands where you are working.
    const spot = look && look.x > whole.x && look.x < whole.x + whole.w && look.y > whole.y && look.y < whole.y + whole.h ? { x: look.x, y: look.y } : undefined;
    const made = addThing(edits, drawing, view, thing, spot);
    onChange(made.edits);
    setChosen(made.ids);
    setOpen('');
  };

  const one = chosen.length === 1 ? chosen[0] : null;
  const oneRect = one ? rectFor(one) : null;
  const oneItem = one ? itemOf(edits, one) : undefined;
  const onePart = drawing.parts.find((part) => part.id === one);
  const facing = oneItem ? oneItem.view === view : true;
  const gaps = one && oneRect && !drag?.kind.match(/turn|box|pan/) ? gapsOf(oneRect, [...rects].filter(([id]) => id !== one).map(([, rect]) => rect)) : null;
  const handles = one && oneRect && facing ? handlesFor(drawing, edits, one, view, oneRect) : [];
  const X = (x: number) => (x - (look?.x ?? 0)) / k + area[0] / 2;
  const Y = (y: number) => ((look?.y ?? 0) - y) / k + area[1] / 2;
  const canCut = drawing.parts.some((part) => part.kind === 'board' && Math.abs(part.u[ways[view].into]) < 0.01 && Math.abs(part.v[ways[view].into]) < 0.01);

  return (
    <div className="draw-edit" onKeyDown={keys}>
      <svg ref={svg} tabIndex={0} className="draw-canvas-2d" role="application" aria-label="Editor. Tap a piece to change it." onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {look && (
          <>
            <Grid look={look} area={area} />
            <g transform={`translate(${area[0] / 2 - look.x / k} ${area[1] / 2 + look.y / k}) scale(${1 / k})`}>
              {art.map((item, index) => (item.k === 'poly' ? <path key={index} d={`M${item.pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}${item.open ? '' : 'Z'}`} fill={item.fill ?? 'none'} stroke={item.stroke} strokeWidth="1.1" vectorEffect="non-scaling-stroke" strokeLinejoin="round" /> : null))}
              {cuts.map((item) => <path key={item.id} d={outlineIn(item, view)} className="draw-cut" vectorEffect="non-scaling-stroke" />)}
              {shadows.map(({ id, d }, index) => <path key={index} d={d} data-part={id} fillRule="evenodd" className={chosen.includes(id) ? 'draw-hit is-chosen' : 'draw-hit'} vectorEffect="non-scaling-stroke" />)}
              {cuts.map((item) => <path key={item.id} d={outlineIn(item, view)} data-part={item.id} className={chosen.includes(item.id) ? 'draw-hit is-chosen' : 'draw-hit'} vectorEffect="non-scaling-stroke" />)}
            </g>
            {guides.map((guide, index) => <line key={index} className="draw-guide" {...(guide.x !== undefined ? { x1: X(guide.x), x2: X(guide.x), y1: 0, y2: area[1] } : { x1: 0, x2: area[0], y1: Y(guide.y!), y2: Y(guide.y!) })} />)}
            {widest && view === 'front' && !chosen.length && <g className="draw-widest"><circle cx={X(widest.x)} cy={Y(widest.y)} r={widest.d / 2 / k} /><text x={X(widest.x)} y={Y(widest.y) + 5}>{widest.d}</text></g>}
            {gaps && oneRect && (
              <g className="draw-gaps">
                {gaps.left ? <Gap a={[X(oneRect.x - gaps.left), Y(oneRect.y + oneRect.h / 2)]} b={[X(oneRect.x), Y(oneRect.y + oneRect.h / 2)]} value={gaps.left} /> : null}
                {gaps.right ? <Gap a={[X(oneRect.x + oneRect.w), Y(oneRect.y + oneRect.h / 2)]} b={[X(oneRect.x + oneRect.w + gaps.right), Y(oneRect.y + oneRect.h / 2)]} value={gaps.right} /> : null}
                {gaps.down ? <Gap a={[X(oneRect.x + oneRect.w / 2), Y(oneRect.y)]} b={[X(oneRect.x + oneRect.w / 2), Y(oneRect.y - gaps.down)]} value={gaps.down} /> : null}
                {gaps.up ? <Gap a={[X(oneRect.x + oneRect.w / 2), Y(oneRect.y + oneRect.h)]} b={[X(oneRect.x + oneRect.w / 2), Y(oneRect.y + oneRect.h + gaps.up)]} value={gaps.up} /> : null}
              </g>
            )}
            {drag?.kind === 'box' && <rect className="draw-marquee" x={X(Math.min(drag.from[0], drag.to[0]))} y={Y(Math.max(drag.from[1], drag.to[1]))} width={Math.abs(drag.to[0] - drag.from[0]) / k} height={Math.abs(drag.to[1] - drag.from[1]) / k} />}
            {handles.map((handle) => (
              <g key={handle.name} transform={`translate(${X(handle.x) + handle.ox} ${Y(handle.y) + handle.oy})`} className={handle.name === 'turn' ? 'draw-handle is-turn' : 'draw-handle'}>
                {handle.name === 'turn' ? <circle r="7" /> : <rect x="-6" y="-6" width="12" height="12" rx="2" />}
                <circle r="19" data-handle={handle.name} className="draw-grab" />
              </g>
            ))}
            {onePart && oneRect && drag && 'started' in drag && drag.started && <text className="draw-tag" x={X(oneRect.x + oneRect.w / 2)} y={Y(oneRect.y) + 24}>{drag.kind === 'turn' ? `${oneItem?.turn ?? 0}°` : drag.kind === 'size' ? sizeWords(drawing, edits, one!) : `${Math.round(oneRect.x - whole.x)}, ${Math.round(oneRect.y - whole.y)}`}</text>}
          </>
        )}
      </svg>

      <div className="draw-views-pick">{(Object.keys(ways) as View[]).map((name) => <button key={name} type="button" aria-pressed={view === name} onClick={() => { setView(name); setChosen(chosen); }}>{viewNames[name]}</button>)}</div>
      <div className="draw-zoom">
        <Tool label="Zoom out" onClick={() => zoom(1.3)}><path d="M6 12h12" /></Tool>
        <Tool label="Zoom in" onClick={() => zoom(1 / 1.3)}><path d="M6 12h12M12 6v12" /></Tool>
        <Tool label="See it all" onClick={() => fit()}><path d="M5 9V5h4M15 5h4v4M19 15v4h-4M9 19H5v-4" /></Tool>
        <Tool label={full ? 'Leave full screen' : 'Full screen'} onClick={onFull}>{full ? <path d="M9 5v4H5M15 5v4h4M19 15h-4v4M5 15h4v4" /> : <path d="M13.5 5H19v5.500M19 5l-6.5 6.500M10.5 19H5v-5.500M5 19l6.5-6.5" />}</Tool>
      </div>
      {open === 'shapes' && <Shapes canCut={canCut} onPick={put} />}
      {open === 'letters' && <Letters canCut={canCut} onPick={put} />}
      <div className="draw-tools" role="toolbar" aria-label="Add">
        <Tool label="Upright bar" words="Upright" onClick={() => put({ type: 'bar', upright: true })}><path d="M10 4h4v16h-4z" /></Tool>
        <Tool label="Cross bar" words="Cross" onClick={() => put({ type: 'bar', upright: false })}><path d="M4 10h16v4H4z" /></Tool>
        <Tool label="Shapes" words="Shape" on={open === 'shapes'} onClick={() => setOpen(open === 'shapes' ? '' : 'shapes')}><path d="M12 3l2.6 5.8 6.2.600-4.7 4.2 1.4 6.200L12 16.500l-5.5 3.3 1.4-6.200L3.2 9.400l6.2-.600z" /></Tool>
        <Tool label="Letters" words="Letters" on={open === 'letters'} onClick={() => setOpen(open === 'letters' ? '' : 'letters')}><path d="M5 6V4.500h14V6M12 4.500v15M9 19.500h6" /></Tool>
        <Picture canCut={canCut} onPick={put} />
        <Tool label="Board" words="Board" onClick={() => put({ type: 'shape', shape: 'square', wood: true })}><path d="M3 8l12-3 6 4-12 3zM3 8v3l6 4 12-3V9M9 12v3" /></Tool>
      </div>
    </div>
  );
}

const outlineIn = (item: ShapeItem, view: View) => {
  if (item.view !== view) { const r = itemRect(item, view); return pathOf([[[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]]]); }
  const { across, up } = ways[view];
  return pathOf(shapeOutline(item).flat().map((loop) => loop.map(([x, y]) => { const p = worldAt(item, x - item.w / 2, y - item.h / 2); return [p[across], p[up]] as [number, number]; })));
};

function Gap({ a, b, value }: { a: [number, number]; b: [number, number]; value: number }) {
  const flat = Math.abs(a[1] - b[1]) < 1;
  const long = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const words = String(Math.round(value));
  const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const wide = words.length * 7.5 + 10;
  if (long < 8) return null;
  return <g><line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />{(flat ? long > wide + 4 : long > 24) && <><rect x={x - wide / 2} y={y - 9} width={wide} height="18" rx="4" /><text x={x} y={y + 4.5}>{words}</text></>}</g>;
}

function Grid({ look, area }: { look: Look; area: [number, number] }) {
  const step = [10, 50, 100, 500, 1000].find((size) => size / look.k > 26) ?? 5000;
  const size = step / look.k;
  const x = (((area[0] / 2 - look.x / look.k) % size) + size) % size;
  const y = (((area[1] / 2 + look.y / look.k) % size) + size) % size;
  return <><defs><pattern id="draw-grid" width={size} height={size} x={x} y={y} patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#c3ccd5" /></pattern></defs><rect width={area[0]} height={area[1]} fill="url(#draw-grid)" /></>;
}

function Tool({ label, words, on, onClick, children }: { label: string; words?: string; on?: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-label={label} title={label} aria-pressed={on} onClick={onClick}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>{words && <span>{words}</span>}</button>;
}

function AddOrCut({ cut, setCut }: { cut: boolean; setCut: (cut: boolean) => void }) {
  return <div className="draw-switch"><button type="button" aria-pressed={!cut} onClick={() => setCut(false)}>Add</button><button type="button" aria-pressed={cut} onClick={() => setCut(true)}>Cut out</button></div>;
}

function Shapes({ canCut, onPick }: { canCut: boolean; onPick: (thing: NewThing) => void }) {
  const [cut, setCut] = useState(false);
  return (
    <div className="draw-pop">
      {canCut && <AddOrCut cut={cut} setCut={setCut} />}
      <div className="draw-shapes">{shapeList.map((shape) => (
        <button key={shape} type="button" aria-label={shapeNames[shape]} title={shapeNames[shape]} onClick={() => onPick({ type: 'shape', shape, cut })}>
          <svg viewBox="-4 -44 48 48" aria-hidden="true"><path d={pathOf(shapeOutline({ shape, w: shape === 'spear' || shape === 'leaf' ? 22 : 40, h: shape === 'wave' ? 14 : 40, band: cut ? (['scroll', 'curl', 'wave'].includes(shape) ? 4 : 0) : 4 }).flat().map((loop) => loop.map(([x, y]) => [x + (shape === 'spear' || shape === 'leaf' ? 9 : 0), y + (shape === 'wave' ? 13 : 0)] as [number, number])))} fillRule="evenodd" /></svg>
        </button>
      ))}</div>
    </div>
  );
}

// Any picture of black on white, as lines from 0 to 1 that can be stretched to any size.
export function unitLoops(found: Trace): { loops: Loop[]; ratio: number } {
  const box = boxOf(found.loops);
  return { ratio: box.h / box.w, loops: found.loops.map((loop) => loop.map(([x, y]) => [Math.round(((x - box.x) / box.w) * 1000) / 1000, Math.round(((y - box.y) / box.h) * 1000) / 1000])) };
}

function Letters({ canCut, onPick }: { canCut: boolean; onPick: (thing: NewThing) => void }) {
  const [text, setText] = useState('');
  const [cut, setCut] = useState(false);
  const add = async () => {
    const words = text.trim();
    if (!words) return;
    const face = getComputedStyle(document.body).fontFamily;
    const font = `800 190px ${face}`;
    await document.fonts.load(font, words).catch(() => {});
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.font = font;
    canvas.width = Math.min(4000, Math.ceil(context.measureText(words).width) + 40);
    canvas.height = 280;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.font = font;
    context.fillStyle = '#000000';
    context.fillText(words, 20, 210, canvas.width - 40);
    const found = trace(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, false, 0.8);
    if (found.loops.length) onPick({ type: 'shape', shape: 'own', text: words, cut, ...unitLoops(found) });
  };
  return (
    <div className="draw-pop">
      {canCut && <AddOrCut cut={cut} setCut={setCut} />}
      <form className="draw-letters" onSubmit={(event) => { event.preventDefault(); void add(); }}><input autoFocus maxLength={40} value={text} onChange={(event) => setText(event.target.value)} aria-label="Letters or numbers" placeholder="No. 24" /><button type="submit" className="primary-button">Add</button></form>
    </div>
  );
}

function Picture({ canCut, onPick }: { canCut: boolean; onPick: (thing: NewThing) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState(false);
  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    const found = await tracePicture(file);
    setProblem(!found?.loops.length);
    if (found?.loops.length) onPick({ type: 'shape', shape: 'own', cut: canCut, ...unitLoops(found) });
  };
  return <><input ref={input} type="file" hidden accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={pick} /><Tool label={problem ? 'No clear shape in that picture. Try another.' : 'Logo from a picture'} words={problem ? 'Try another' : 'Logo'} onClick={() => input.current?.click()}><path d="M4 5h16v14H4zM4 15l4.5-4.5 4 4 2.5-2.5 5 5M15.5 9h.01" /></Tool></>;
}

export async function tracePicture(file: File, most = 700): Promise<Trace | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, most / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return trace(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  } catch { return null; }
}

type Knob = { name: string; x: number; y: number; ox: number; oy: number };
function handlesFor(drawing: Drawing, edits: Edits, id: string, view: View, rect: Rect): Knob[] {
  const item = itemOf(edits, id);
  const { across, up, into } = ways[view];
  if (item) {
    const w = item.type === 'bar' ? item.length : item.w;
    const h = item.type === 'bar' ? item.size : item.h;
    const spot = (sx: number, sy: number) => { const p = worldAt(item, (sx * w) / 2, (sy * h) / 2); return { x: p[across], y: p[up] }; };
    const push = (sx: number, sy: number, by: number) => { const n = Math.hypot(sx, sy) || 1; const [a, b] = turned([(sx / n) * by, (sy / n) * by], item.turn ?? 0); return { ox: a, oy: -b }; };
    const sides = item.type === 'bar' ? [[-1, 0], [1, 0]] : [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    return [...sides.map(([sx, sy]) => ({ name: `${sx},${sy}`, ...spot(sx, sy), ...push(sx, sy, item.type === 'bar' ? 0 : 7) })), { name: 'turn', ...spot(0, 1), ...push(0, 1, 30) }];
  }
  const part = drawing.parts.find((one) => one.id === id);
  if (!part || part.kind === 'slant') return [];
  const mid = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, ox: 0, oy: 0 };
  if (part.kind === 'tube') {
    if (part.axis === into || part.mitre) return [];
    return part.axis === across ? [{ ...mid, name: '-1,0', x: rect.x }, { ...mid, name: '1,0', x: rect.x + rect.w }] : [{ ...mid, name: '0,-1', y: rect.y }, { ...mid, name: '0,1', y: rect.y + rect.h }];
  }
  if (part.cut.disc || Math.abs(part.u[into]) > 0.01 || Math.abs(part.v[into]) > 0.01) return [];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => ({ name: `${sx},${sy}`, x: sx < 0 ? rect.x : rect.x + rect.w, y: sy < 0 ? rect.y : rect.y + rect.h, ox: sx * 7, oy: -sy * 7 }));
}

// Pulling one end or corner of a piece by dx, dy while the opposite one stays put.
function stretched(base: Edits, drawing: Drawing, id: string, view: View, sx: number, sy: number, dx: number, dy: number, keep: boolean, rect: Rect): Edits {
  const item = itemOf(base, id);
  if (item) {
    const [lx, ly] = turned([dx, dy], -(item.turn ?? 0));
    const w0 = item.type === 'bar' ? item.length : item.w;
    const h0 = item.type === 'bar' ? item.size : item.h;
    let w = Math.max(20, Math.round((w0 + sx * lx) * 10) / 10);
    let h = item.type === 'bar' ? h0 : Math.max(20, Math.round((h0 + sy * ly) * 10) / 10);
    if (item.type === 'bar') w = Math.min(6000, w);
    else if (keep || item.text || item.shape === 'own' || item.shape === 'circle') { const by = Math.max(w / w0, h / h0); w = Math.round(w0 * by); h = Math.round(h0 * by); }
    const [mx, my] = turned([(sx * (w - w0)) / 2, (sy * (h - h0)) / 2], item.turn ?? 0);
    const spot = { x: Math.round((item.x + mx) * 10) / 10, y: Math.round((item.y + my) * 10) / 10 };
    return setItem(base, id, item.type === 'bar' ? { ...spot, length: w } : ({ ...spot, w, h } as Partial<Item>));
  }
  const part = drawing.parts.find((one) => one.id === id);
  const { across, up } = ways[view];
  const d = [...(base.moved?.[id]?.d ?? [0, 0, 0])] as Vec;
  if (part?.kind === 'tube') {
    const along = part.axis === across;
    const start = along ? rect.w : rect.h;
    const way = along ? sx : sy;
    const run = Math.min(6000, Math.max(20, Math.round(start + way * (along ? dx : dy))));
    if (way < 0) d[part.axis] -= run - start;
    return setMove(base, id, { d, run });
  }
  if (part?.kind === 'board') {
    const w = Math.max(20, Math.round(rect.w + sx * dx));
    const h = Math.max(20, Math.round(rect.h + sy * dy));
    // The corner a board is measured from can be on either side of it.
    const low = (axis: 0 | 1 | 2) => part.u[axis] + part.v[axis] > 0;
    if ((sx < 0) === low(across)) d[across] -= (w - rect.w) * (low(across) ? 1 : -1);
    if ((sy < 0) === low(up)) d[up] -= (h - rect.h) * (low(up) ? 1 : -1);
    const flat = Math.abs(part.u[across]) > 0.01;
    return setMove(base, id, { d, w: flat ? w : h, h: flat ? h : w });
  }
  return base;
}

function sizeWords(drawing: Drawing, edits: Edits, id: string) {
  const item = itemOf(edits, id) ?? (() => { const part = drawing.parts.find((one) => one.id === id); return part && asItem(part); })();
  return !item ? '' : item.type === 'bar' ? `${Math.round(item.length)}` : `${Math.round(item.w)} x ${Math.round(item.h)}`;
}
export type { ShapeName };
