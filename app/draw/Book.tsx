'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { pictureArt } from '../lib/draw/art';
import { book, findAll, groups, recipeOf } from '../lib/draw/book/index';
import { leadsFor } from '../lib/draw/book/leads';
import { design } from '../lib/draw/book/make';
import type { Recipe } from '../lib/draw/book/recipe';
import { draw, findModel, type Edits, type Sizes } from '../lib/draw/models';
import { routeBrief } from '../lib/route-brief';
import Picture from './Picture';

type Pick = (made: { sizes: Sizes; edits: Edits; name: string }, asked?: string, notes?: string[]) => void;
type Art = ReturnType<typeof pictureArt>;
const box = { x: 0, y: 0, w: 100, h: 80 };
const arts = new Map<string, Art>();
function artOf(recipe: Recipe): Art {
  const have = arts.get(recipe.id);
  if (have) return have;
  const { sizes, edits } = design(recipe);
  const art = pictureArt(draw(findModel('own')!, sizes, 1, undefined, edits), { x: 4, y: 4, w: 92, h: 72 }, 0.3);
  arts.set(recipe.id, art);
  return art;
}
export const firstShape = 'A first shape. Our team works out the rest with you.';

// One design, drawn once it comes into sight, each in its own turn so typing is never held up.
function Card({ recipe, name, onPick }: { recipe: Recipe; name: string; onPick: () => void }) {
  const place = useRef<HTMLLIElement>(null);
  const [art, setArt] = useState<Art | null>(() => arts.get(recipe.id) ?? null);
  useEffect(() => {
    if (art || !place.current) return;
    const watch = new IntersectionObserver(([seen]) => { if (seen.isIntersecting) { watch.disconnect(); setTimeout(() => setArt(artOf(recipe))); } }, { rootMargin: '300px' });
    watch.observe(place.current);
    return () => watch.disconnect();
  }, [art, recipe]);
  return <li ref={place}><button type="button" onClick={onPick}><span>{art && <Picture art={art} box={box} />}</span><strong>{name}</strong></button></li>;
}

// Everything that can be started from, by kind or by name.
const usually = 'Popular';
export default function Book({ usual, onPick }: { usual: (find: string) => ReactNode; onPick: Pick }) {
  const [group, setGroup] = useState<string>(usually);
  const [find, setFind] = useState('');
  const looking = find.trim().toLowerCase();
  const list = useMemo(() => (looking ? findAll(looking) : book.filter((one) => one.group === group).map((recipe) => ({ recipe, said: {}, name: recipe.name }))), [looking, group]);
  return (
    <section className="draw-book" aria-labelledby="draw-book">
      <div className="draw-book-top"><h2 id="draw-book">Recipe book</h2><input type="search" aria-label="Find in the recipe book" placeholder="Find a design" value={find} onChange={(event) => setFind(event.target.value)} /></div>
      {!looking && <div className="draw-book-groups" role="group" aria-label="Kinds">{[usually, ...groups].map((one) => <button key={one} type="button" aria-pressed={one === group} onClick={() => setGroup(one)}>{one}</button>)}</div>}
      <ul className="draw-starts">{(looking || group === usually) && usual(looking)}{list.map(({ recipe, said, name }) => <Card key={recipe.id} recipe={recipe} name={name} onPick={() => onPick({ ...design(recipe, said), name }, '', recipe.start ? [firstShape] : [])} />)}</ul>
    </section>
  );
}

// For something nobody has a name for yet: what it has to do gives it a shape to begin with.
const purposes: [string, string][] = [['Holds things', 'yamstand'], ['Carries weight', 'toolstand'], ['Covers', 'shelter'], ['Contains', 'jewellery'], ['Moves', 'platformtruck'], ['Turns', 'drive']];
export function Purpose({ words, onPick, onBlank, onBack }: { words: string; onPick: Pick; onBlank: () => void; onBack: () => void }) {
  const near = useMemo(() => leadsFor(words), [words]);
  return (
    <section className="draw-book" aria-labelledby={near.length ? 'draw-near' : 'draw-purpose'}>
      {near.length > 0 && <><div className="draw-book-top"><h2 id="draw-near">Start from one of these</h2><button type="button" className="text-button" onClick={onBack}>Back</button></div>
        <ul className="draw-starts is-four">{near.map(({ recipe, name }) => <Card key={recipe.id} recipe={recipe} name={name} onPick={() => onPick({ ...design(recipe), name }, words, recipe.start ? [firstShape] : [])} />)}</ul></>}
      <div className="draw-book-top"><h2 id="draw-purpose">What should it do?</h2>{!near.length && <button type="button" className="text-button" onClick={onBack}>Back</button>}</div>
      <ul className="draw-starts is-six">{purposes.map(([does, id]) => { const recipe = recipeOf(id)!; return <Card key={id} recipe={recipe} name={does} onPick={() => onPick({ ...design(recipe), name: words.slice(0, 60) }, words, [firstShape])} />; })}</ul>
      <p className="draw-book-else"><button type="button" className="text-button" onClick={onBlank}>Draw it yourself</button><Link href={`${routeBrief(words)}?brief=${encodeURIComponent(words)}`}>Send it to our team</Link></p>
    </section>
  );
}
