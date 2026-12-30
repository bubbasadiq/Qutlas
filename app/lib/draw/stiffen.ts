// Makes a design strong enough for its load by going up one size at a time, only where it is working too hard.
import { asSection, sectionOf } from './craft.ts';
import { fitted } from './holding.ts';
import { put } from './more.ts';
import { asItem, itemOf, setItem, setMove, tubeSizes } from './edit.ts';
import { loadOf, type Load, type Result } from './load.ts';
import { draw, findModel, settle, type Drawing, type Edits, type Item, type Model, type Sizes } from './models.ts';
import { kinds, plainTube, profileOf } from './section.ts';
import { stuff, type Stuff } from './stuff.ts';

const deepOf = (id: string) => { const p = profileOf(id)!; return p.area * p.h; }; // near enough to strength to put sizes in order
const bigger = (id: string): string | undefined => { const kind = kinds[id.split('-')[0]]; return kind?.sizes.filter((one) => deepOf(one) > deepOf(id) * 1.05 && profileOf(one)!.h >= profileOf(id)!.h).sort((a, b) => deepOf(a) - deepOf(b))[0]; };

// The same, asked for from another thread.
export const stiffenWork = ({ model, sizes, edits, load }: { model: string; sizes: Sizes; edits: Edits; load: Load }) => stiffen(findModel(model)!, sizes, edits, load);
const members = (drawing: Drawing) => drawing.parts.some((part) => part.kind === 'tube' || part.kind === 'slant');
export function stiffen(model: Model, sizes: Sizes, edits: Edits, load: Load): { sizes: Sizes; edits: Edits; result: Result; done: boolean; changed: string[] } {
  let [s, e] = [sizes, edits];
  const changed = new Set<string>();
  let drawing = draw(model, s, 1, undefined, e);
  let result = loadOf(drawing, load);
  for (let go = 0; go < 24; go += 1) {
    if (result.why || !result.worst) break;
    const over = Object.entries(result.use).filter(([, n]) => n > 1).map(([id]) => id);
    if (!over.length && (result.sagOk || result.most >= load.kg)) return { sizes: s, edits: e, result, done: true, changed: [...changed] };
    // A joint that is overworked gets a bigger weld or bolt, or more of them.
    let joined = false;
    for (const id of over) {
      const fix = id.startsWith('joint:') ? e.more?.joints?.[id.slice(6).replace(/\/back$/, '')] : undefined;
      const next = fix && fitted(drawing, fix, result.pulls, 0.95);
      if (!next) continue;
      e = put(e, 'joints', id.slice(6).replace(/\/back$/, ''), next);
      changed.add(`joint:${next.how}`);
      joined = true;
    }
    if (joined) { drawing = draw(model, s, 1, undefined, e); result = loadOf(drawing, load); continue; }
    if (over.length && over.every((id) => id.startsWith('joint:') || id === 'wall')) break; // thicker metal does not help a wall
    // Too bendy rather than too weak: the bars doing the most go up.
    const ids = over.length ? over.filter((id) => !id.startsWith('joint:') && id !== 'wall') : Object.entries(result.use).filter(([id]) => !id.startsWith('joint:') && id !== 'wall').sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => id);
    let moved = false;
    // Sheet that bends is as strong as the square of its thickness and as stiff as the cube, so it can go straight to about the right one.
    const thicker = (list: number[], t: number, use: number) => { const want = t * Math.max(Math.sqrt(use), result.sagOk ? 1 : Math.cbrt(load.kg / Math.max(result.most, load.kg / 60))) * 0.97; return list.find((n) => n > t + 0.01 && n >= want) ?? list.filter((n) => n > t + 0.01).pop(); };
    const gauge = drawing.parts.length ? undefined : model.params.find((param) => param.key === 'thickness');
    if (gauge) { // a ready-made shape is all one sheet
      const to = thicker(gauge.choices ?? [], s.thickness, Math.max(...ids.map((id) => result.use[id] ?? 1)));
      if (!to) break;
      s = settle(model, { ...s, thickness: to });
      changed.add('thickness');
      drawing = draw(model, s, 1, undefined, e);
      result = loadOf(drawing, load);
      continue;
    }
    // A design with one tube size keeps to one.
    const tube = model.id === 'own' ? undefined : model.params.find((param) => param.key === 'tube');
    const next = tube?.choices?.find((one) => one > s.tube);
    if (tube && next && ids.some((id) => { const part = drawing.parts.find((one) => one.id === id); return part && !part.item && part.kind !== 'board' && part.size === s.tube; })) {
      s = settle(model, { ...s, tube: next });
      changed.add('tube');
      moved = true;
    } else {
      const seen = new Set<string>();
      for (const id of ids) {
        const part = drawing.parts.find((one) => one.id === id);
        if (!part) continue;
        // Pieces that match go up together, so nothing ends up lopsided.
        const same = drawing.parts.filter((one) => one.label === part.label && one.kind === part.kind && !/\/(back|side|shelf)$/.test(one.id));
        for (const one of same.length ? same : [part]) {
          const own = one.id.replace(/\/(back|side|shelf)$/, '');
          if (seen.has(own)) continue;
          seen.add(own);
          const item = itemOf(e, own);
          if (one.kind === 'board') {
            const m = (drawing.solids.find((solid) => solid.part === one.id)?.material ?? 'steel') as Stuff;
            const t = members(drawing) ? stuff[m].sheet.find((n) => n > one.t + 0.01) : thicker(stuff[m].sheet, one.t, result.use[one.id] ?? 1);
            if (!t) { if ('rails' in s && s.rails < 6 && !seen.has('rails')) { seen.add('rails'); s = settle(model, { ...s, rails: s.rails + 1 }); changed.add('rails'); moved = true; } continue; }
            // One lying flat grows upwards, so it still sits on what is under it.
            e = item ? setItem(e, own, { t, ...('view' in item && item.view === 'top' && 'z' in item ? { z: item.z + (t - one.t) / 2 } : {}) } as Partial<Item>) : setMove(e, own, { t });
          } else if (item?.type === 'form' && (item.form === 'fold' || item.form === 'tray')) {
            const m = (drawing.solids.find((solid) => solid.part === one.id)?.material ?? 'steel') as Stuff;
            const t = thicker(stuff[m].sheet, item.p.t, result.use[one.id] ?? 1);
            if (!t) continue;
            e = setItem(e, own, { p: { ...item.p, t } } as Partial<Item>);
          } else {
            const bar = item ?? asItem(one);
            if (bar?.type !== 'bar') continue;
            const now = sectionOf(bar);
            if (plainTube(now) && !bar.section) { const to = tubeSizes.find((n) => n > bar.size); if (!to) continue; e = item ? setItem(e, own, { size: to } as Partial<Item>) : setMove(e, own, { size: to }); }
            else { const to = bigger(now); if (!to) continue; e = asSection(e, drawing, own, to); }
          }
          changed.add(one.label);
          moved = true;
        }
      }
    }
    if (!moved) break;
    drawing = draw(model, s, 1, undefined, e);
    result = loadOf(drawing, load);
  }
  return { sizes: s, edits: e, result, done: !result.why && result.most >= load.kg * 0.999, changed: [...changed] };
}
