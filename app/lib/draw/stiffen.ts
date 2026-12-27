// Makes a design strong enough for its load by going up one size at a time, only where it is working too hard.
import { asSection, sectionOf } from './craft.ts';
import { asItem, itemOf, setItem, setMove, tubeSizes } from './edit.ts';
import { loadOf, type Load, type Result } from './load.ts';
import { draw, settle, type Edits, type Item, type Model, type Sizes } from './models.ts';
import { kinds, plainTube, profileOf } from './section.ts';
import { stuff, type Stuff } from './stuff.ts';

const deepOf = (id: string) => { const p = profileOf(id)!; return p.area * p.h; }; // near enough to strength to put sizes in order
const bigger = (id: string): string | undefined => { const kind = kinds[id.split('-')[0]]; return kind?.sizes.filter((one) => deepOf(one) > deepOf(id) * 1.05 && profileOf(one)!.h >= profileOf(id)!.h).sort((a, b) => deepOf(a) - deepOf(b))[0]; };

export function stiffen(model: Model, sizes: Sizes, edits: Edits, load: Load): { sizes: Sizes; edits: Edits; result: Result; done: boolean; changed: string[] } {
  let [s, e] = [sizes, edits];
  const changed = new Set<string>();
  let drawing = draw(model, s, 1, undefined, e);
  let result = loadOf(drawing, load);
  for (let go = 0; go < 24; go += 1) {
    if (result.why || !result.worst) break;
    const over = Object.entries(result.use).filter(([, n]) => n > 1).map(([id]) => id);
    if (!over.length && (result.sagOk || result.most >= load.kg)) return { sizes: s, edits: e, result, done: true, changed: [...changed] };
    // Too bendy rather than too weak: the bars doing the most go up.
    const ids = over.length ? over : Object.entries(result.use).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => id);
    let moved = false;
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
            const t = stuff[m].sheet.find((n) => n > one.t + 0.01);
            if (!t) { if ('rails' in s && s.rails < 6 && !seen.has('rails')) { seen.add('rails'); s = settle(model, { ...s, rails: s.rails + 1 }); changed.add('rails'); moved = true; } continue; }
            e = item ? setItem(e, own, { t } as Partial<Item>) : setMove(e, own, { t });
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
