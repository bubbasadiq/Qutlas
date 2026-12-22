import type { StockKind } from './lib/steel';

// Real cross-sections of the steel we stock, drawn at one scale.
const ring = (w: number, t: number, r: number) => {
  const box = (at: number, size: number, corner: number) => `M${at + corner} ${at}h${size - 2 * corner}a${corner} ${corner} 0 0 1 ${corner} ${corner}v${size - 2 * corner}a${corner} ${corner} 0 0 1 ${-corner} ${corner}h${-(size - 2 * corner)}a${corner} ${corner} 0 0 1 ${-corner} ${-corner}v${-(size - 2 * corner)}a${corner} ${corner} 0 0 1 ${corner} ${-corner}z`;
  return box(0, w, r) + box(t, w - 2 * t, Math.max(0.5, r - t));
};

const paths: Record<StockKind, string> = {
  sheet: 'M0 42h60v5h-60z',
  angle: 'M7 2h5v36a4 4 0 0 0 4 4h36v5h-45z',
  flat: 'M14 42h32v5h-32z',
  tube: ring(45, 4, 6),
  pipe: ring(45, 4, 22.5),
};

export function SteelProfile({ kind }: { kind: StockKind }) {
  const round = kind === 'tube' || kind === 'pipe';
  return <svg className="profile" viewBox="0 0 60 48" width="60" height="48" aria-hidden="true"><path d={paths[kind]} transform={round ? 'translate(7.5 2)' : undefined} fillRule="evenodd" /></svg>;
}
