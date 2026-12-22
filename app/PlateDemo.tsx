'use client';

import { useRouter } from 'next/navigation';
import { PointerEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { formatDay, formatNaira, lineErrors, quoteOrder, type CutLine, type SheetLine } from './lib/steel';

// A real plate on the homepage. It is drawn to scale and priced by the same engine as the steel page,
// so what people see here is what they pay there.
const CUT_LIST = 'qutlas-steel-cut-list';
const SCALE = 1.42; // drawing units per millimetre
const LEFT = 34;
const TOP = 62;
const limits = { width: [140, 420], height: [100, 280] } as const;
const clamp = (value: number, [low, high]: readonly [number, number]) => Math.min(high, Math.max(low, Math.round(value / 10) * 10));

function holeCentres(count: number, width: number, height: number) {
  const inset = 26;
  const right = width - inset;
  const bottom = height - inset;
  if (count === 0) return [];
  if (count === 2) return [[inset, height / 2], [right, height / 2]];
  const corners = [[inset, inset], [right, inset], [inset, bottom], [right, bottom]];
  return count === 4 ? corners : [...corners, [width / 2, inset], [width / 2, bottom]];
}

const never = () => () => {};

export default function PlateDemo() {
  const router = useRouter();
  const svg = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(400);
  const [height, setHeight] = useState(240);
  const [thickness, setThickness] = useState(3);
  const [holes, setHoles] = useState(4);
  const [quantity, setQuantity] = useState(20);
  const [dragging, setDragging] = useState(false);
  const inBrowser = useSyncExternalStore(never, () => true, () => false);

  const line: SheetLine = useMemo(() => ({ type: 'sheet', shape: 'rectangle', thickness, width: Math.min(width, height), length: Math.max(width, height), holes, holeDiameter: 14, bends: 0, quantity }), [width, height, thickness, holes, quantity]);
  const order = useMemo(() => quoteOrder([line], { primer: false, delivery: 'abuja' }), [line]);

  const w = width * SCALE;
  const h = height * SCALE;
  const depth = 5 + thickness * 1.6;

  const drag = (event: PointerEvent<SVGGElement>) => {
    if (!dragging || !svg.current) return;
    const matrix = svg.current.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    setWidth(clamp((point.x - LEFT) / SCALE, limits.width));
    setHeight(clamp((point.y - TOP) / SCALE, limits.height));
  };

  const orderThis = () => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(CUT_LIST) || 'null') as { lines?: CutLine[]; options?: unknown } | null;
      const kept = (saved?.lines ?? []).filter((item) => lineErrors(item).length === 0);
      window.localStorage.setItem(CUT_LIST, JSON.stringify({ lines: [...kept, line], options: saved?.options ?? { primer: false, delivery: 'abuja' } }));
    } catch {
      // storage blocked: the steel page opens empty
    }
    router.push('/materials/steel/');
  };

  return (
    <div className="plate">
      <svg ref={svg} className="plate-drawing" viewBox="0 0 700 500" role="img" aria-label={`Steel plate, ${width} by ${height} millimetres, ${thickness} millimetres thick, with ${holes} holes, drawn to scale`}>
        <defs>
          <pattern id="steel" patternUnits="userSpaceOnUse" x={LEFT} y={TOP} width="720" height="540"><image href="/images/steel.webp" width="720" height="540" preserveAspectRatio="none" /></pattern>
          {/* The colours steel turns around a fresh cut: straw, bronze, purple, blue. */}
          <radialGradient id="heat">
            <stop offset="0.42" stopColor="#ffc552" stopOpacity="0.95" />
            <stop offset="0.54" stopColor="#c8763a" stopOpacity="0.7" />
            <stop offset="0.68" stopColor="#7a4fa3" stopOpacity="0.5" />
            <stop offset="0.84" stopColor="#4a74c4" stopOpacity="0.3" />
            <stop offset="1" stopColor="#4a74c4" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect x={LEFT + depth + 8} y={TOP + depth + 12} width={w} height={h} rx="12" fill="#2A2A72" opacity="0.13" />
        <rect x={LEFT + depth} y={TOP + depth} width={w} height={h} rx="11" fill="#6f7c8c" />
        <rect x={LEFT} y={TOP} width={w} height={h} rx="11" fill="url(#steel)" />
        <rect x={LEFT + 0.75} y={TOP + 0.75} width={w - 1.5} height={h - 1.5} rx="10.5" fill="none" stroke="#fff" strokeOpacity="0.75" strokeWidth="1.5" />
        {holeCentres(holes, width, height).map(([x, y], index) => {
          const cx = LEFT + x * SCALE;
          const cy = TOP + y * SCALE;
          return (
            <g key={index}>
              <circle cx={cx} cy={cy} r="25" fill="url(#heat)" />
              <circle cx={cx} cy={cy} r="10" fill="#6f7c8c" />
              <circle cx={cx + 1.6} cy={cy + 1.6} r="8.6" fill="#e9f5ff" />
            </g>
          );
        })}

        <g className="plate-dims">
          <path d={`M${LEFT} ${TOP - 26}H${LEFT + w}M${LEFT} ${TOP - 34}v16M${LEFT + w} ${TOP - 34}v16`} />
          <path d={`M${LEFT + w + depth + 26} ${TOP}V${TOP + h}M${LEFT + w + depth + 18} ${TOP}h16M${LEFT + w + depth + 18} ${TOP + h}h16`} />
          <text x={LEFT + w / 2} y={TOP - 36} textAnchor="middle">{width} mm</text>
          <text transform={`translate(${LEFT + w + depth + 46} ${TOP + h / 2}) rotate(90)`} textAnchor="middle">{height} mm</text>
        </g>

        <g className={dragging ? 'plate-handle is-held' : 'plate-handle'}
          onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setDragging(true); }}
          onPointerMove={drag} onPointerUp={() => setDragging(false)} onPointerCancel={() => setDragging(false)}>
          <circle cx={LEFT + w} cy={TOP + h} r="40" fill="transparent" />
          <circle cx={LEFT + w} cy={TOP + h} r="19" fill="#FFA400" />
          <path d={`M${LEFT + w - 7} ${TOP + h - 7}l14 14m0-9v9h-9M${LEFT + w - 7} ${TOP + h + 2}v-9h9`} fill="none" stroke="#171936" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>

      <div className="plate-order">
        <p className="plate-sentence">
          <label><span className="sr-only">How many plates</span><select value={quantity} onChange={(event) => setQuantity(Number(event.target.value))}>{[1, 5, 10, 20, 50, 100].map((item) => <option key={item} value={item}>{item}</option>)}</select></label> steel {quantity === 1 ? 'plate' : 'plates'},{' '}
          <label><span className="sr-only">Width in millimetres</span><select value={width} onChange={(event) => setWidth(Number(event.target.value))}>{Array.from({ length: 29 }, (_, index) => 140 + index * 10).map((item) => <option key={item} value={item}>{item}</option>)}</select></label> by{' '}
          <label><span className="sr-only">Height in millimetres</span><select value={height} onChange={(event) => setHeight(Number(event.target.value))}>{Array.from({ length: 19 }, (_, index) => 100 + index * 10).map((item) => <option key={item} value={item}>{item}</option>)}</select></label> mm,{' '}
          <label><span className="sr-only">Thickness</span><select value={thickness} onChange={(event) => setThickness(Number(event.target.value))}>{[2, 3, 4, 5, 6, 8, 10].map((item) => <option key={item} value={item}>{item} mm</option>)}</select></label> thick, with{' '}
          <label><span className="sr-only">Holes in each plate</span><select value={holes} onChange={(event) => setHoles(Number(event.target.value))}>{[0, 2, 4, 6].map((item) => <option key={item} value={item}>{item === 0 ? 'no holes' : `${item} holes`}</option>)}</select></label>
        </p>
        <div className="plate-price" aria-live="polite">
          <p className="plate-total">{formatNaira(order.total)}</p>
          <p>{quantity > 1 && <>{formatNaira(Math.round(order.total / quantity))} each. </>}Delivered in Abuja{inBrowser ? ` by ${formatDay(order.arrivalDate)}` : ''}, VAT included.</p>
        </div>
        <button type="button" className="primary-button" onClick={orderThis}>Add to my cut list</button>
      </div>
    </div>
  );
}
