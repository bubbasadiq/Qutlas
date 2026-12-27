// What we check before we cut. It goes to the team with the order, and is not put in front of the customer.
import type { Drawing } from './job.ts';
import { mixing, type Stuff } from './stuff.ts';

// Plain facts about a design that people do want to see. Everything else a drawing has to say about itself is for the workshop.
const fact = /^(Clear gap|Leaves \d|Hinges, lock|Inside edge|Drawn for panels|Open at the top)|only metal bends|no room for that pattern|too narrow in places|run into each other/;
export const factsOf = (drawing: Drawing) => drawing.checks.filter((check) => fact.test(check)).map((check) => check.replace(/ Check yours\.$/, '').replace(/ Ask us first\.$/, ''));

export function checksFor(drawing: Drawing, { used, own, changed, load, holds, widest }: { used: Stuff[]; own: boolean; changed: boolean; load?: number; holds?: number; widest?: number }): string[] {
  return [...new Set([
    ...(drawing.engineer ? [drawing.engineer] : []),
    ...(own ? ['Drawn by the customer. Check its strength and what it stands on.'] : changed ? ['Changed from our design. Check its strength again.'] : []),
    ...(load ? [`Must hold ${load}kg.${holds ? ` Our estimate is ${holds}kg, spread evenly.` : ''}`] : []),
    ...(widest && widest > 100 ? [`Widest opening ${widest}mm. A small child can get through more than 100mm.`] : []),
    ...mixing(used),
    ...drawing.checks.filter((check) => !fact.test(check)),
  ])];
}
