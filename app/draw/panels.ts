// How the workspace is laid out on this device: which panels are open and how wide. Kept apart from the drawing, so it is never undone or shared.
import { useCallback, useState, useSyncExternalStore } from 'react';

export type Side = 'left' | 'right';
export type Layout = { left: number; right: number; showLeft: boolean; showRight: boolean; grid: boolean };
export const widths: Record<Side, { least: number; most: number; start: number }> = { left: { least: 180, most: 420, start: 232 }, right: { least: 220, most: 460, start: 264 } };
const KEY = 'qutlas-layout';
const start: Layout = { left: widths.left.start, right: widths.right.start, showLeft: true, showRight: true, grid: true };
export const within = (side: Side, wide: number) => Math.round(Math.min(widths[side].most, Math.max(widths[side].least, wide)));

function kept(): Layout {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<Layout>;
    const size = (side: Side) => (typeof raw[side] === 'number' && Number.isFinite(raw[side]) ? within(side, raw[side]!) : start[side]);
    return { left: size('left'), right: size('right'), showLeft: raw.showLeft !== false, showRight: raw.showRight !== false, grid: raw.grid !== false };
  } catch { return start; }
}
export function useLayout(): [Layout, (change: Partial<Layout>) => void] {
  const [layout, setLayout] = useState<Layout>(() => (typeof window === 'undefined' ? start : kept()));
  const change = useCallback((next: Partial<Layout>) => setLayout((now) => { const all = { ...now, ...next }; try { window.localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* for this visit only */ } return all; }), []);
  return [layout, change];
}

// On a phone the panels slide up over the drawing, one at a time.
const narrow = '(max-width: 940px)';
const listen = (tell: () => void) => { const media = window.matchMedia(narrow); media.addEventListener('change', tell); return () => media.removeEventListener('change', tell); };
export const useNarrow = () => useSyncExternalStore(listen, () => window.matchMedia(narrow).matches, () => false);
