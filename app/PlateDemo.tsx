'use client';

import { useRouter } from 'next/navigation';
import { PointerEvent, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { formatDay, formatNaira, lineErrors, quoteOrder, sheetGauges, type CutLine, type OrderOptions, type SheetLine } from './lib/steel';

// A real plate on the homepage. It is drawn to scale and priced by the same engine as the steel page,
// so what people see here is what they pay there.
const CUT_LIST = 'qutlas-steel-cut-list';
const LEFT = 34;
const TOP = 62;
const frame = { width: 596, height: 398 }; // drawing units the plate can fill
const range = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => from + index * step);

const quantities = [...range(1, 10, 1), 12, 15, 20, 25, 30, 40, 50, 60, 75, 100, 150, 200, 250, 300, 400, 500];
const sizes = [...range(50, 600, 10), ...range(620, 1220, 20), ...range(1250, 2400, 50), 2440]; // mm
const across = sizes;
const down = sizes.filter((size) => size <= 1220); // a full sheet is 2440 x 1220
const holeCounts = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20];
const holeSizes = [5, 6, 8, 10, 12, 14, 16, 18, 20, 25, 30, 40, 50]; // mm
const nearest = (list: number[], value: number) => list.reduce((best, item) => (Math.abs(item - value) < Math.abs(best - value) ? item : best));

// Drawing units per millimetre. The plate keeps its scale while it is pulled, and is refitted once it outgrows the frame or gets too small to read.
const largestScale = (width: number, height: number) => Math.min(frame.width / width, frame.height / height);
const fits = (scale: number, width: number, height: number) => scale <= largestScale(width, height) && scale >= largestScale(width, height) * 0.5;
const fit = (width: number, height: number) => {
  const largest = largestScale(width, height);
  // Leave room to pull it bigger, unless it is already a full sheet.
  return width === 2440 || height === 1220 ? largest : largest * 0.8;
};

// Holes sit in rows near the edges, evenly spaced. An odd one goes in the middle.
function holeCentres(count: number, size: number, width: number, height: number) {
  const inset = size / 2 + Math.max(size, 12);
  const middle: [number, number] = [width / 2, height / 2];
  if (count === 0) return [];
  if (count === 1) return [middle];
  const pairs = count <= 3 ? count : Math.floor(count / 2);
  const turned = height > width;
  const long = turned ? height : width;
  const short = turned ? width : height;
  const points = (count <= 3 ? [short / 2] : [inset, short - inset]).flatMap((edge) => Array.from({ length: pairs }, (_, index): [number, number] => [inset + (index * (long - 2 * inset)) / (pairs - 1), edge]));
  if (count > 3 && count % 2) points.push([long / 2, short / 2]);
  return turned ? points.map(([x, y]): [number, number] => [y, x]) : points;
}

// Whether that many holes leave steel between them.
function holesFit(count: number, size: number, width: number, height: number) {
  const points = holeCentres(count, size, width, height);
  return points.every(([x, y], index) => x >= size && y >= size && x <= width - size && y <= height - size
    && points.slice(index + 1).every(([a, b]) => Math.hypot(a - x, b - y) >= size * 1.5));
}

const never = () => () => {};

export default function PlateDemo() {
  const router = useRouter();
  const svg = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(400);
  const [height, setHeight] = useState(240);
  const [thickness, setThickness] = useState(3);
  const [holes, setHoles] = useState(4);
  const [holeSize, setHoleSize] = useState(14);
  const [scale, setScale] = useState(() => fit(400, 240));
  const handle = useRef<SVGGElement>(null);
  const grab = useRef({ x: 0, y: 0, holes: 0 });
  const [quantity, setQuantity] = useState(20);
  const [dragging, setDragging] = useState(false);
  const inBrowser = useSyncExternalStore(never, () => true, () => false);

  const line: SheetLine = useMemo(() => ({ type: 'sheet', shape: 'rectangle', thickness, width: Math.min(width, height), length: Math.max(width, height), holes, holeDiameter: holeSize, bends: 0, quantity }), [width, height, thickness, holes, holeSize, quantity]);
  const order = useMemo(() => quoteOrder([line], { primer: false, delivery: 'collect', shared: true }), [line]);

  const w = width * scale;
  const h = height * scale;
  const depth = Math.max(3, thickness * scale);
  const sheets = order.buying[0]?.split(': ')[1];

  // One way to change the plate, so the drawing, the words and the price can never disagree.
  const change = (next: { width?: number; height?: number; thickness?: number; holes?: number; holeSize?: number }, refit = true) => {
    const plate = { width, height, thickness, holes, holeSize, ...next };
    // A hole cannot be narrower than the steel is thick, and holes need steel between them.
    if (plate.holeSize < Math.max(5, plate.thickness)) plate.holeSize = holeSizes.find((size) => size >= plate.thickness)!;
    while (!holesFit(plate.holes, plate.holeSize, plate.width, plate.height)) plate.holes = holeCounts[holeCounts.indexOf(plate.holes) - 1];
    setWidth(plate.width);
    setHeight(plate.height);
    setThickness(plate.thickness);
    setHoles(plate.holes);
    setHoleSize(plate.holeSize);
    if (refit && !fits(scale, plate.width, plate.height)) setScale(fit(plate.width, plate.height));
  };

  // A finger on the corner moves the plate, never the page. Browsers do not honour touch-action on a shape inside a drawing,
  // and React's own touch listeners cannot stop a scroll, so these are added by hand.
  useEffect(() => {
    const corner = handle.current;
    const still = (event: TouchEvent) => { if (event.cancelable) event.preventDefault(); };
    corner?.addEventListener('touchstart', still, { passive: false });
    corner?.addEventListener('touchmove', still, { passive: false });
    return () => {
      corner?.removeEventListener('touchstart', still);
      corner?.removeEventListener('touchmove', still);
    };
  }, []);

  const pointAt = (event: PointerEvent<SVGGElement>) => {
    const matrix = svg.current?.getScreenCTM();
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : null;
  };
  const hold = (event: PointerEvent<SVGGElement>) => {
    const point = pointAt(event);
    if (!point) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    grab.current = { x: point.x - LEFT - w, y: point.y - TOP - h, holes };
    setDragging(true);
  };
  const drag = (event: PointerEvent<SVGGElement>) => {
    const point = dragging && pointAt(event);
    if (!point) return;
    change({
      holes: grab.current.holes, // pulling it small and back again keeps its holes
      width: nearest(across.filter((size) => size * scale <= frame.width), (point.x - grab.current.x - LEFT) / scale),
      height: nearest(down.filter((size) => size * scale <= frame.height), (point.y - grab.current.y - TOP) / scale),
    }, false);
  };
  const letGo = () => {
    setDragging(false);
    // At the edge of the frame, step back so it can be pulled further.
    const atEdge = (width * scale > frame.width - 20 && width < 2440) || (height * scale > frame.height - 20 && height < 1220);
    if (atEdge || !fits(scale, width, height)) setScale(fit(width, height));
  };

  const orderThis = () => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(CUT_LIST) || 'null') as { lines?: CutLine[]; options?: Partial<OrderOptions> } | null;
      const kept = (saved?.lines ?? []).filter((item) => lineErrors(item).length === 0);
      window.localStorage.setItem(CUT_LIST, JSON.stringify({ lines: [...kept, line], options: { primer: false, delivery: 'collect', ...saved?.options, shared: true } }));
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
        {holeCentres(holes, holeSize, width, height).map(([x, y], index) => {
          const cx = LEFT + x * scale;
          const cy = TOP + y * scale;
          const radius = (holeSize / 2) * scale;
          return (
            <g key={index}>
              <circle cx={cx} cy={cy} r={radius * 2.4} fill="url(#heat)" />
              <circle cx={cx} cy={cy} r={radius} fill="#6f7c8c" />
              <circle cx={cx + radius * 0.1} cy={cy + radius * 0.1} r={radius * 0.88} fill="#ffffff" />
            </g>
          );
        })}

        <g className="plate-dims">
          <path d={`M${LEFT} ${TOP - 26}H${LEFT + w}M${LEFT} ${TOP - 34}v16M${LEFT + w} ${TOP - 34}v16`} />
          <path d={`M${LEFT + w + depth + 26} ${TOP}V${TOP + h}M${LEFT + w + depth + 18} ${TOP}h16M${LEFT + w + depth + 18} ${TOP + h}h16`} />
          <text x={LEFT + w / 2} y={TOP - 36} textAnchor="middle">{width} mm</text>
          <text transform={`translate(${LEFT + w + depth + 46} ${TOP + h / 2}) rotate(90)`} textAnchor="middle">{height} mm</text>
        </g>

        <g ref={handle} className={dragging ? 'plate-handle is-held' : 'plate-handle'}
          onPointerDown={hold}
          onPointerMove={drag} onPointerUp={letGo} onPointerCancel={letGo}>
          <circle cx={LEFT + w} cy={TOP + h} r="40" fill="transparent" />
          <circle cx={LEFT + w} cy={TOP + h} r="19" fill="#FFA400" />
          <path d={`M${LEFT + w - 7} ${TOP + h - 7}l14 14m0-9v9h-9M${LEFT + w - 7} ${TOP + h + 2}v-9h9`} fill="none" stroke="#171936" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>

      <div className="plate-order">
        <p className="plate-sentence">
          <label><span className="sr-only">How many plates</span><select value={quantity} onChange={(event) => setQuantity(Number(event.target.value))}>{quantities.map((item) => <option key={item} value={item}>{item}</option>)}</select></label> steel {quantity === 1 ? 'plate' : 'plates'},{' '}
          <label><span className="sr-only">Width in millimetres</span><select value={width} onChange={(event) => change({ width: Number(event.target.value) })}>{across.map((item) => <option key={item} value={item}>{item}</option>)}</select></label> by{' '}
          <label><span className="sr-only">Height in millimetres</span><select value={height} onChange={(event) => change({ height: Number(event.target.value) })}>{down.map((item) => <option key={item} value={item}>{item}</option>)}</select></label> mm,{' '}
          <label><span className="sr-only">Thickness</span><select value={thickness} onChange={(event) => change({ thickness: Number(event.target.value) })}>{sheetGauges.map(({ thickness: item }) => <option key={item} value={item}>{item} mm</option>)}</select></label> thick, with{' '}
          <label><span className="sr-only">Holes in each plate</span><select value={holes} onChange={(event) => change({ holes: Number(event.target.value) })}>{holeCounts.filter((item) => holesFit(item, holeSize, width, height)).map((item) => <option key={item} value={item}>{item === 0 ? 'no holes' : item === 1 ? '1 hole' : `${item} holes`}</option>)}</select></label>
          {holes > 0 && <>{' '}of <label><span className="sr-only">Hole size</span><select value={holeSize} onChange={(event) => change({ holeSize: Number(event.target.value) })}>{holeSizes.filter((item) => item >= thickness && holesFit(1, item, width, height)).map((item) => <option key={item} value={item}>{item} mm</option>)}</select></label></>}
        </p>
        <div className="plate-price" aria-live="polite">
          <p className={order.total >= 1e7 ? 'plate-total is-long' : 'plate-total'}>{formatNaira(order.total)}</p>
          {quantity > 1 && <p className="plate-each">{formatNaira(order.lines[0]?.unitPrice ?? 0)} each, cut from {sheets}</p>}
          <p>{inBrowser && <>{order.weightKg > 1000 ? 'Over a tonne, so we confirm the date' : `Ready to send by ${formatDay(order.arrivalDate)}`}<br /></>}VAT included, plus delivery</p>
        </div>
        <button type="button" className="primary-button" onClick={orderThis}>Order this</button>
      </div>
    </div>
  );
}
