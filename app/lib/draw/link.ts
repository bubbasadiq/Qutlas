// A drawing as an address, so it can be sent to someone, reopened or refreshed without losing it.
import { findModel, settle, startSizes } from './models.ts';
import type { Spec } from './read.ts';

export function toQuery({ model, sizes, units, load, holes }: Spec) {
  const start = startSizes(findModel(model)!);
  const query = new URLSearchParams({ part: model });
  for (const [key, value] of Object.entries(sizes)) if (value !== start[key]) query.set(key, String(value));
  if (units > 1) query.set('n', String(units));
  if (load) query.set('hold', String(load));
  if (holes) query.set('at', holes.map((hole) => [hole.x, hole.y, hole.d].join('.')).join('_'));
  return query.toString();
}

export function fromQuery(query: URLSearchParams): Spec | null {
  const model = findModel(query.get('part') ?? '');
  if (!model) return null;
  const sizes = startSizes(model);
  for (const { key } of model.params) { const value = Number(query.get(key)); if (query.has(key) && Number.isFinite(value)) sizes[key] = value; }
  const whole = (key: string, most: number) => { const value = Math.round(Number(query.get(key))); return value >= 1 && value <= most ? value : 0; };
  const at = model.id === 'plate' ? query.get('at') : null;
  const holes = at?.split('_').slice(0, 200).map((item) => item.split('.').map(Number)).filter((item) => item.length === 3 && item.every((n) => Number.isFinite(n) && n > 0)).map(([x, y, d]) => ({ x, y, d }));
  const load = whole('hold', 100000);
  return { model: model.id, sizes: settle(model, sizes), units: whole('n', 500) || 1, ...(load ? { load } : {}), ...(holes ? { holes } : {}) };
}
