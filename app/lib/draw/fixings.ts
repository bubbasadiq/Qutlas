// Every way two pieces can be joined, which materials each suits, and the sizes it comes in.
// Hole sizes for bolts follow ISO 273 (medium fit). Tapping drills are the usual ones for coarse threads. Everything else is a starting size to change.
import type { Meet } from './joinery.ts';
import { boardsOf, isMetal, isTimber, stones, type Stuff } from './stuff.ts';

export type Kind = 'Weld' | 'Rivet' | 'Bolt and screw' | 'Fold' | 'Solder' | 'Glue' | 'Cut joint' | 'Nail' | 'Fitting';
export type Run = 'round' | 'sides' | 'one' | 'stitch';
export type Fixing = {
  name: string; kind: Kind;
  suits: (a: Stuff, b: Stuff) => boolean;
  fits?: (meet: Meet) => string; // why it cannot be done here, or nothing
  sizes?: number[]; size?: string; start?: (meet: Meet) => number; // size: what the number is
  many?: boolean; // so many of them, spread along the joint
  run?: Run[]; // how far a weld goes
  makes: 'bead' | 'dots' | 'through' | 'tapped' | 'into' | 'seam' | 'none' | 'tenon' | 'housing' | 'tongue' | 'dowel' | 'slip' | 'fingers' | 'tails' | 'tabs' | 'halving' | 'mitre' | 'scarf' | 'slide';
  buys?: string; // what goes on the list to buy
  tip: string;
};

const ferrous = (one: Stuff) => ['steel', 'stainless', 'chequer'].includes(one);
const red = (one: Stuff) => one === 'brass' || one === 'copper';
export const isWood = (one: Stuff) => isTimber(one) || boardsOf.includes(one);
const both = (test: (one: Stuff) => boolean) => (a: Stuff, b: Stuff) => test(a) && test(b);
const either = (one: (s: Stuff) => boolean, two: (s: Stuff) => boolean) => (a: Stuff, b: Stuff) => (one(a) && two(b)) || (one(b) && two(a));
const metal = both(isMetal);
const wood = both(isWood);
const timber = both(isTimber);
const stone = (one: Stuff) => stones.includes(one);
const melts = (a: Stuff, b: Stuff) => (ferrous(a) && ferrous(b)) || (a === b && (a === 'aluminium' || a === 'copper'));
const drills = (one: Stuff) => !stone(one) && one !== 'glass';

// Reasons, in words for the person drawing.
const mm = (n: number) => `${Math.round(n * 10) / 10}mm`;
const thin = ({ a, b }: Meet) => Math.min(a.skin, b.skin);
const thick = ({ a, b }: Meet) => Math.max(a.skin, b.skin);
const flatOn = (meet: Meet) => (meet.how === 'face' ? '' : 'Needs one laid flat on the other.');
const endOn = (meet: Meet) => (meet.how === 'end' ? '' : 'Needs the end or edge of one against the other.');
const endToEnd = (meet: Meet) => (meet.how === 'ends' ? '' : 'Needs two edges meeting.');
const crossing = (meet: Meet) => (meet.how === 'cross' ? '' : 'cross');
const corner = (meet: Meet) => (meet.how !== 'cross' ? 'cross' : meet.corner ? '' : 'Only at a corner, where two ends meet.');
const atLeast = (t: number) => (meet: Meet) => (thin(meet) < t ? `For ${mm(t)} and thicker.` : '');
const upTo = (t: number) => (meet: Meet) => (thick(meet) > t ? `For sheet up to ${mm(t)}.` : '');
const sheets = (t: number) => (meet: Meet) => (![meet.a, meet.b].every((one) => one.kind === 'sheet') ? 'Sheet to sheet only.' : upTo(t)(meet));
const grip = (t: number) => (meet: Meet) => flatOn(meet) || (meet.a.skin + meet.b.skin > t ? `Too thick. It holds up to ${mm(t)} in all.` : '');
const all = (...tests: ((meet: Meet) => string)[]) => (meet: Meet) => tests.reduce((why, test) => why || test(meet), '');
const near = (sizes: number[], n: number) => sizes.reduce((best, one) => (Math.abs(one - n) < Math.abs(best - n) ? one : best));

const legs = [2, 3, 4, 5, 6, 8, 10, 12];
const leg = (meet: Meet) => near(legs, Math.min(10, thin(meet)));
const everyRun: Run[] = ['round', 'sides', 'one'];
const rivets = [3.2, 4, 4.8, 6.4];
const bolts = [5, 6, 8, 10, 12, 16, 20];
const small = [4, 5, 6, 8, 10];
const screws = [3, 3.5, 4, 5, 6];
const boltFor = (meet: Meet) => { const t = Math.max(meet.a.skin, meet.b.skin); return bolts.filter((one) => one <= Math.max(5, meet.short / 3)).reduce((best, one) => (one <= (t < 4 ? 6 : t <= 6 ? 8 : t <= 12 ? 10 : 12) ? one : best), 5); };
const screwFor = (meet: Meet) => near(screws, Math.max(3, Math.min(6, (meet.how === 'end' ? meet.short : meet.a.deep + meet.b.deep) / 5)));
const third = (sizes: number[]) => (meet: Meet) => near(sizes, meet.short / 3);
const cuts = [3, 6, 8, 10, 12, 15, 18, 20, 25, 30, 40, 50];
const into = (part: number) => (meet: Meet) => near(cuts, meet.face.deep * part);
const nails = [25, 40, 50, 65, 75, 100, 125, 150];
const nailFor = (meet: Meet) => { const over = Math.min(meet.a.deep, meet.b.deep, meet.face.deep); return nails.find((one) => one >= over * 2.5) ?? 150; };
const nailed = (meet: Meet) => (meet.how === 'face' || meet.how === 'end' ? (meet.how === 'end' && meet.short < 12 ? 'The edge is too thin to nail or screw into.' : '') : 'Needs one against the other.');
const solidEnd = (meet: Meet) => endOn(meet);

const list = {
  // Welds
  fillet: { name: 'Fillet', kind: 'Weld', suits: melts, fits: (meet) => (meet.how === 'ends' ? 'Two edges in line need a butt weld.' : ''), sizes: legs, size: 'Leg', start: leg, run: everyRun, makes: 'bead', tip: 'The everyday weld, in the corner where two pieces meet.' },
  stitch: { name: 'Stitched fillet', kind: 'Weld', suits: melts, fits: (meet) => (meet.how === 'ends' ? 'Two edges in line need a butt weld.' : meet.long < 100 ? 'Too short to stitch. Weld all of it.' : ''), sizes: legs, size: 'Leg', start: leg, run: ['stitch'], makes: 'bead', tip: '25mm on, 50mm off. Less heat, so thin metal stays flat.' },
  tack: { name: 'Tacks', kind: 'Weld', suits: melts, many: true, sizes: legs, size: 'Across', start: leg, makes: 'dots', tip: 'Holds it in place until it is welded fully.' },
  butt: { name: 'Square butt', kind: 'Weld', suits: melts, fits: all((meet) => (meet.how === 'face' ? 'Needs edges meeting.' : ''), upTo(4)), run: everyRun, makes: 'bead', tip: 'Edge to edge, no preparation. Up to about 4mm.' },
  vee: { name: 'V butt', kind: 'Weld', suits: melts, fits: all((meet) => (meet.how === 'face' ? 'Needs edges meeting.' : ''), atLeast(4)), run: everyRun, makes: 'bead', tip: 'Edges ground to a V, so the weld goes right through.' },
  doublevee: { name: 'Double V butt', kind: 'Weld', suits: melts, fits: all(endToEnd, atLeast(12)), run: ['sides'], makes: 'bead', tip: 'A V from both sides, for thick plate you can reach behind.' },
  bevel: { name: 'Bevel', kind: 'Weld', suits: melts, fits: all((meet) => (meet.how === 'face' ? 'Needs an edge against the other.' : ''), atLeast(5)), run: everyRun, makes: 'bead', tip: 'One edge ground back. Full strength in a T.' },
  ugroove: { name: 'U butt', kind: 'Weld', suits: melts, fits: all(endToEnd, atLeast(16)), run: ['one', 'sides'], makes: 'bead', tip: 'Machined edges for very thick plate. Uses less weld than a V.' },
  corner: { name: 'Outside corner', kind: 'Weld', suits: melts, fits: (meet) => (meet.how === 'face' || meet.how === 'ends' ? 'Needs two pieces meeting at a corner.' : ''), sizes: legs, size: 'Weld', start: leg, run: ['one', 'sides'], makes: 'bead', tip: 'Along the outside of a box or frame. Grinds smooth.' },
  lap: { name: 'Lap', kind: 'Weld', suits: melts, fits: flatOn, sizes: legs, size: 'Leg', start: leg, run: everyRun, makes: 'bead', tip: 'One sheet over another, welded along the edge.' },
  plug: { name: 'Plug', kind: 'Weld', suits: melts, fits: flatOn, sizes: [6, 8, 10, 12, 16, 20], size: 'Hole', start: (meet) => near([6, 8, 10, 12, 16, 20], thin(meet) * 2 + 4), many: true, makes: 'dots', tip: 'Holes in the top piece, filled with weld. Hidden once ground.' },
  slot: { name: 'Slot', kind: 'Weld', suits: melts, fits: flatOn, sizes: [8, 10, 12, 16, 20], size: 'Slot width', start: (meet) => near([8, 10, 12, 16, 20], thin(meet) * 2 + 4), many: true, makes: 'dots', tip: 'Like a plug weld, but longer, so it holds more.' },
  spot: { name: 'Spot', kind: 'Weld', suits: melts, fits: all(flatOn, upTo(3)), many: true, sizes: [4, 5, 6, 8], size: 'Across', start: () => 5, makes: 'dots', tip: 'Squeezed and melted in a machine. For thin sheet.' },
  seam: { name: 'Seam', kind: 'Weld', suits: melts, fits: all(flatOn, upTo(3)), run: ['one', 'sides'], makes: 'bead', tip: 'Spot welds run together. Holds water.' },
  stud: { name: 'Welded stud', kind: 'Weld', suits: melts, fits: flatOn, many: true, sizes: small, size: 'M', start: () => 6, makes: 'through', buys: 'Weld stud and nut', tip: 'A thread welded to one piece, so nothing shows outside.' },
  flare: { name: 'Flare', kind: 'Weld', suits: melts, fits: (meet) => ([meet.a, meet.b].some((one) => one.kind === 'pipe') && meet.how === 'face' ? '' : 'Needs a round bar or pipe lying along the other.'), run: ['sides', 'one'], makes: 'bead', tip: 'Fills the gap beside a round bar.' },
  // Rivets
  pop: { name: 'Blind rivet', kind: 'Rivet', suits: (a, b) => metal(a, b) || either(isMetal, (one) => boardsOf.includes(one) || one === 'acrylic')(a, b), fits: grip(12), many: true, sizes: rivets, size: 'Across', start: (meet) => near(rivets, thin(meet) * 3), makes: 'through', buys: 'Blind rivet', tip: 'Set from one side with a hand gun. Good on closed tube.' },
  popflat: { name: 'Flush blind rivet', kind: 'Rivet', suits: metal, fits: all(grip(12), atLeast(1.5)), many: true, sizes: rivets, size: 'Across', start: (meet) => near(rivets, thin(meet) * 3), makes: 'through', buys: 'Blind rivet, countersunk', tip: 'Sits level with the face. The hole is countersunk.' },
  sealed: { name: 'Sealed rivet', kind: 'Rivet', suits: metal, fits: grip(10), many: true, sizes: [3.2, 4, 4.8], size: 'Across', start: () => 4, makes: 'through', buys: 'Blind rivet, closed end', tip: 'Closed at the end, so water stays out.' },
  solid: { name: 'Solid rivet', kind: 'Rivet', suits: metal, fits: (meet) => flatOn(meet) || ([meet.a, meet.b].some((one) => one.hollow) ? 'Needs a hammer on both sides, so not on closed tube.' : ''), many: true, sizes: [3, 4, 5, 6, 8, 10, 12, 16], size: 'Across', start: (meet) => near([3, 4, 5, 6, 8, 10, 12, 16], thin(meet) * 2), makes: 'through', buys: 'Solid rivet', tip: 'Hammered from both sides. Strong, and good to look at.' },
  lockbolt: { name: 'Lock bolt', kind: 'Rivet', suits: metal, fits: (meet) => flatOn(meet) || (meet.a.skin + meet.b.skin < 3 ? 'For 3mm in all and thicker.' : ''), many: true, sizes: [6.4, 8, 10, 12], size: 'Across', start: () => 6.4, makes: 'through', buys: 'Lock bolt and collar', tip: 'Will not shake loose. For trailers and machines.' },
  drive: { name: 'Hammer rivet', kind: 'Rivet', suits: (a, b) => metal(a, b) || either(isMetal, isWood)(a, b), fits: grip(25), many: true, sizes: [4.8, 6.4], size: 'Across', start: () => 4.8, makes: 'through', buys: 'Drive rivet', tip: 'One pin, one knock, no gun.' },
  // Bolts and screws
  bolt: { name: 'Bolt and nut', kind: 'Bolt and screw', suits: (a, b) => (drills(a) && drills(b) && (isMetal(a) || isMetal(b) || (a === 'acrylic' || b === 'acrylic'))), fits: flatOn, many: true, sizes: bolts, size: 'M', start: boltFor, makes: 'through', buys: 'Bolt, nut and washers', tip: 'Strong, and comes apart again.' },
  csk: { name: 'Flush bolt', kind: 'Bolt and screw', suits: (a, b) => drills(a) && drills(b) && (isMetal(a) || isMetal(b)), fits: (meet) => flatOn(meet) || (meet.over.skin < 3 ? 'The top piece is under 3mm, too thin to sink the head.' : ''), many: true, sizes: small, size: 'M', start: () => 6, makes: 'through', buys: 'Countersunk bolt and nut', tip: 'The head sits level with the face.' },
  tapped: { name: 'Tapped hole', kind: 'Bolt and screw', suits: (a, b) => isMetal(a) && isMetal(b), fits: (meet) => flatOn(meet) || (meet.under.skin < 4 ? 'The back piece is too thin to hold a thread. Use a rivet nut.' : ''), many: true, sizes: small, size: 'M', start: (meet) => near(small, meet.under.skin), makes: 'tapped', buys: 'Machine screw', tip: 'The thread is cut in the back piece. No nut.' },
  rivnut: { name: 'Rivet nut', kind: 'Bolt and screw', suits: metal, fits: (meet) => flatOn(meet) || (meet.under.skin > 5 ? 'The back piece is thick enough to tap.' : ''), many: true, sizes: [4, 5, 6, 8, 10], size: 'M', start: () => 6, makes: 'tapped', buys: 'Rivet nut and screw', tip: 'A thread for thin sheet and closed tube.' },
  weldnut: { name: 'Weld nut', kind: 'Bolt and screw', suits: (a, b) => ferrous(a) && ferrous(b), fits: (meet) => flatOn(meet) || (meet.under.hollow ? 'You cannot reach inside closed tube to weld it.' : ''), many: true, sizes: [5, 6, 8, 10, 12], size: 'M', start: () => 8, makes: 'through', buys: 'Weld nut and bolt', tip: 'The nut is fixed behind, where a spanner cannot reach.' },
  tek: { name: 'Self drilling screw', kind: 'Bolt and screw', suits: (a, b) => metal(a, b) || either(isMetal, isWood)(a, b), fits: grip(12), many: true, sizes: [4.2, 4.8, 5.5, 6.3], size: 'Across', start: () => 4.8, makes: 'into', buys: 'Self drilling screw', tip: 'Drills its own hole. Quick, for cladding and roofing.' },
  ubolt: { name: 'U bolt', kind: 'Bolt and screw', suits: (a, b) => isMetal(a) || isMetal(b), fits: (meet) => ([meet.a, meet.b].some((one) => one.kind === 'pipe') && meet.how === 'face' ? '' : 'Needs pipe lying on the other piece.'), many: true, sizes: [6, 8, 10, 12], size: 'M', start: () => 8, makes: 'none', buys: 'U bolt and nuts', tip: 'Goes round the pipe, so the pipe is not drilled.' },
  woodscrew: { name: 'Wood screw', kind: 'Bolt and screw', suits: (a, b) => wood(a, b) || either(isWood, (one) => isMetal(one) || one === 'acrylic')(a, b), fits: nailed, many: true, sizes: screws, size: 'Across', start: screwFor, makes: 'into', buys: 'Wood screw', tip: 'Drill a smaller hole first, so the wood does not split.' },
  pocket: { name: 'Pocket screw', kind: 'Bolt and screw', suits: wood, fits: (meet) => endOn(meet) || (meet.short < 12 ? 'For 12mm and thicker.' : ''), many: true, sizes: [25, 32, 38, 50, 63], size: 'Length', start: (meet) => near([25, 32, 38, 50, 63], meet.short * 1.7), makes: 'none', buys: 'Pocket screw', tip: 'Driven at a slope from the back. Quick frames and tables.' },
  confirmat: { name: 'Board screw', kind: 'Bolt and screw', suits: both((one) => boardsOf.includes(one)), fits: (meet) => endOn(meet) || (meet.short < 15 ? 'For board of 15mm and thicker.' : ''), many: true, sizes: [5, 7], size: 'Across', start: (meet) => (meet.short >= 18 ? 7 : 5), makes: 'into', buys: 'Confirmat screw', tip: 'A thick screw made for the edge of board.' },
  coachbolt: { name: 'Coach bolt', kind: 'Bolt and screw', suits: (a, b) => wood(a, b) || either(isWood, isMetal)(a, b), fits: flatOn, many: true, sizes: [6, 8, 10, 12, 16], size: 'M', start: (meet) => near([6, 8, 10, 12, 16], (meet.a.deep + meet.b.deep) / 8), makes: 'through', buys: 'Coach bolt, nut and washer', tip: 'A smooth round head that cannot turn in the wood.' },
  coachscrew: { name: 'Coach screw', kind: 'Bolt and screw', suits: (a, b) => timber(a, b) || either(isTimber, isMetal)(a, b), fits: nailed, many: true, sizes: [6, 8, 10, 12], size: 'Across', start: () => 8, makes: 'into', buys: 'Coach screw and washer', tip: 'A big screw turned with a spanner, for heavy timber.' },
  insert: { name: 'Threaded insert', kind: 'Bolt and screw', suits: (a, b) => isWood(a) || isWood(b), fits: (meet) => (meet.how === 'face' || meet.how === 'end' ? '' : 'Needs one against the other.'), many: true, sizes: [4, 5, 6, 8], size: 'M', start: () => 6, makes: 'tapped', buys: 'Threaded insert and screw', tip: 'A metal thread set in the wood, to undo again and again.' },
  barrel: { name: 'Barrel nut', kind: 'Bolt and screw', suits: wood, fits: (meet) => endOn(meet) || (meet.short < 18 ? 'For 18mm and thicker.' : ''), many: true, sizes: [6, 8], size: 'M', start: () => 6, makes: 'into', buys: 'Bolt and barrel nut', tip: 'For beds and tables that come apart.' },
  // Folded together
  grooved: { name: 'Flat lock seam', kind: 'Fold', suits: metal, fits: sheets(1.2), sizes: [5, 6, 8, 10, 12], size: 'Seam', start: () => 6, makes: 'seam', tip: 'Both edges folded over and hooked into each other, then flattened.' },
  standing: { name: 'Standing seam', kind: 'Fold', suits: metal, fits: sheets(1), sizes: [25, 32, 38], size: 'Height', start: () => 25, makes: 'seam', tip: 'Folded together and left standing. For roofs.' },
  pittsburgh: { name: 'Pittsburgh lock', kind: 'Fold', suits: metal, fits: all(sheets(1.5), (meet) => (meet.how === 'end' || meet.how === 'corner' ? '' : 'Needs two sheets meeting at a corner.')), sizes: [6, 8, 10], size: 'Pocket', start: () => 8, makes: 'seam', tip: 'A flange knocked into a pocket. The corner of a duct.' },
  snaplock: { name: 'Snap lock', kind: 'Fold', suits: metal, fits: all(sheets(1.2), (meet) => (meet.how === 'end' || meet.how === 'corner' ? '' : 'Needs two sheets meeting at a corner.')), sizes: [8, 10, 12], size: 'Pocket', start: () => 10, makes: 'seam', tip: 'Pushes in and clicks. No hammering on site.' },
  scleat: { name: 'S cleat', kind: 'Fold', suits: metal, fits: all(sheets(1.5), endToEnd), sizes: [20, 25, 30], size: 'Cleat', start: () => 25, makes: 'seam', buys: 'S cleat', tip: 'Both edges slide into a folded S. Comes apart.' },
  drivecleat: { name: 'Drive cleat', kind: 'Fold', suits: metal, fits: all(sheets(1.5), endToEnd), sizes: [20, 25, 30], size: 'Cleat', start: () => 25, makes: 'seam', buys: 'Drive cleat', tip: 'A strip driven over two folded edges.' },
  hem: { name: 'Hooked hem', kind: 'Fold', suits: metal, fits: sheets(1.5), sizes: [8, 10, 12, 15], size: 'Hem', start: () => 10, makes: 'seam', tip: 'One edge folded over the other. No sharp edge left.' },
  clinch: { name: 'Clinch', kind: 'Fold', suits: metal, fits: all(flatOn, sheets(3)), many: true, sizes: [5, 6, 8, 10], size: 'Across', start: () => 8, makes: 'dots', tip: 'Punched into each other. Nothing to buy, nothing melted.' },
  tabs: { name: 'Tab and slot', kind: 'Fold', suits: (a, b) => (isMetal(a) && isMetal(b)) || both((one) => boardsOf.includes(one))(a, b) || (a === 'acrylic' && b === 'acrylic'), fits: (meet) => solidEnd(meet) || (meet.edge.kind !== 'sheet' || meet.face.kind !== 'sheet' ? 'Sheet or board only.' : ''), many: true, makes: 'tabs', tip: 'Tabs through slots, both in the cutting file. Lines itself up before welding or glue.' },
  twist: { name: 'Twisted tab', kind: 'Fold', suits: metal, fits: (meet) => endOn(meet) || (meet.edge.kind !== 'sheet' || meet.face.kind !== 'sheet' ? 'Sheet only.' : upTo(2)(meet)), many: true, makes: 'tabs', tip: 'The tab goes through and is twisted to lock. No weld.' },
  // Solder
  braze: { name: 'Braze', kind: 'Solder', suits: both((one) => ferrous(one) || red(one)), run: everyRun, makes: 'bead', tip: 'Brass melted into the joint. Joins unlike metals.' },
  silver: { name: 'Silver solder', kind: 'Solder', suits: both((one) => ferrous(one) || red(one)), fits: upTo(6), run: everyRun, makes: 'bead', tip: 'Fine and strong, for small and visible work.' },
  soft: { name: 'Soft solder', kind: 'Solder', suits: (a, b) => (red(a) && (red(b) || ferrous(b))) || (red(b) && ferrous(a)), fits: upTo(3), run: everyRun, makes: 'bead', tip: 'Low heat, light loads. Seals against water.' },
  sweat: { name: 'Capillary socket', kind: 'Solder', suits: both((one) => one === 'copper'), fits: (meet) => ([meet.a, meet.b].every((one) => one.kind === 'pipe') ? '' : 'Pipe to pipe only.'), makes: 'none', buys: 'Capillary fitting', tip: 'Pipe in a socket, solder drawn in by heat.' },
  // Cut joints in wood
  buttwood: { name: 'Plain butt', kind: 'Cut joint', suits: wood, fits: (meet) => (meet.how === 'cross' ? 'Pull them apart so they only touch.' : ''), makes: 'none', tip: 'Cut square and held together. Weak alone, so add screws or dowels.' },
  tenon: { name: 'Mortise and tenon', kind: 'Cut joint', suits: timber, fits: all(endOn, (meet) => (meet.short < 15 ? 'For 15mm and thicker.' : '')), sizes: cuts, size: 'Depth', start: into(2 / 3), makes: 'tenon', tip: 'A tongue in a hole. The strong joint for legs and rails.' },
  throughtenon: { name: 'Through tenon', kind: 'Cut joint', suits: timber, fits: all(endOn, (meet) => (meet.short < 15 ? 'For 15mm and thicker.' : '')), makes: 'tenon', tip: 'Goes right through and shows on the far side.' },
  wedged: { name: 'Wedged tenon', kind: 'Cut joint', suits: timber, fits: all(endOn, (meet) => (meet.short < 15 ? 'For 15mm and thicker.' : '')), makes: 'tenon', buys: 'Hardwood wedge', tip: 'A through tenon, spread with wedges. It cannot pull out.' },
  pinned: { name: 'Pinned tenon', kind: 'Cut joint', suits: timber, fits: all(endOn, (meet) => (meet.short < 20 ? 'For 20mm and thicker.' : '')), sizes: cuts, size: 'Depth', start: into(2 / 3), makes: 'tenon', buys: 'Hardwood pin', tip: 'A pin across the tenon. Holds without glue.' },
  bridle: { name: 'Bridle', kind: 'Cut joint', suits: timber, fits: all(endOn, (meet) => (meet.edge.kind === 'sheet' || meet.face.kind === 'sheet' ? 'For bars and legs, not boards.' : ''), (meet) => (meet.short < 15 ? 'For 15mm and thicker.' : '')), makes: 'tenon', tip: 'A tongue in an open slot. Good at frame corners.' },
  halving: { name: 'Halving lap', kind: 'Cut joint', suits: wood, fits: crossing, makes: 'halving', tip: 'Half cut from each, so the faces finish level.' },
  mitre: { name: 'Mitre', kind: 'Cut joint', suits: wood, fits: corner, makes: 'mitre', tip: 'No end grain shows. For picture frames and trims.' },
  splined: { name: 'Splined mitre', kind: 'Cut joint', suits: wood, fits: corner, makes: 'mitre', buys: 'Spline', tip: 'A mitre with a thin strip let in across it.' },
  housing: { name: 'Housing', kind: 'Cut joint', suits: wood, fits: endOn, sizes: cuts, size: 'Depth', start: into(1 / 3), makes: 'housing', tip: 'The whole end sits in a groove. For shelves.' },
  rebate: { name: 'Rebate', kind: 'Cut joint', suits: wood, fits: all(endOn, (meet) => (meet.atEdge ? '' : 'Only along the edge of the other piece.')), sizes: cuts, size: 'Depth', start: into(1 / 2), makes: 'housing', tip: 'A step cut in the edge. For boxes and cabinet backs.' },
  slidingtail: { name: 'Sliding dovetail', kind: 'Cut joint', suits: wood, fits: all(endOn, (meet) => (meet.atEdge ? 'Not at the very edge.' : ''), (meet) => (meet.short < 12 ? 'For 12mm and thicker.' : '')), sizes: cuts, size: 'Depth', start: into(1 / 3), makes: 'slide', tip: 'Slides in from the side and cannot pull out.' },
  dovetail: { name: 'Dovetail', kind: 'Cut joint', suits: wood, fits: all(endOn, (meet) => (meet.atEdge ? '' : 'Only at a corner.')), many: true, makes: 'tails', tip: 'Flared fingers that lock. For drawers and boxes.' },
  halfblind: { name: 'Hidden dovetail', kind: 'Cut joint', suits: wood, fits: all(endOn, (meet) => (meet.atEdge ? '' : 'Only at a corner.')), many: true, makes: 'tails', tip: 'A dovetail that does not show from the front.' },
  finger: { name: 'Finger', kind: 'Cut joint', suits: (a, b) => wood(a, b) || (a === 'acrylic' && b === 'acrylic'), fits: all(endOn, (meet) => (meet.atEdge ? '' : 'Only at a corner.')), many: true, makes: 'fingers', tip: 'Square fingers, all in the cutting file. For boxes.' },
  tongue: { name: 'Tongue and groove', kind: 'Cut joint', suits: wood, fits: all(endToEnd, (meet) => (meet.short < 12 ? 'For 12mm and thicker.' : '')), sizes: [6, 8, 10, 12, 15], size: 'Tongue', start: () => 8, makes: 'tongue', tip: 'Boards side by side. For floors, doors and panelling.' },
  scarf: { name: 'Scarf', kind: 'Cut joint', suits: timber, fits: endToEnd, makes: 'scarf', tip: 'Long slopes glued together, to make one long piece from two.' },
  dowel: { name: 'Dowels', kind: 'Cut joint', suits: wood, fits: (meet) => (meet.how === 'cross' ? 'Pull them apart so they only touch.' : meet.how !== 'face' && meet.short < 12 ? 'For 12mm and thicker.' : ''), many: true, sizes: [6, 8, 10, 12], size: 'Across', start: third([6, 8, 10, 12]), makes: 'dowel', buys: 'Dowel', tip: 'Round pins in both pieces. Hidden.' },
  biscuit: { name: 'Biscuits', kind: 'Cut joint', suits: wood, fits: (meet) => (meet.how === 'cross' ? 'Pull them apart so they only touch.' : meet.long < 70 ? 'Too short for a biscuit. Use dowels.' : meet.how !== 'face' && meet.short < 12 ? 'For 12mm and thicker.' : ''), many: true, sizes: [0, 10, 20], size: 'Number', start: (meet) => (meet.face.deep >= 18 && meet.short >= 18 ? 20 : 0), makes: 'slip', buys: 'Biscuit', tip: 'Flat ovals that swell in the glue. Fast for board.' },
  domino: { name: 'Loose tenon', kind: 'Cut joint', suits: wood, fits: (meet) => (meet.how === 'cross' ? 'Pull them apart so they only touch.' : meet.long < 35 ? 'Too short. Use a dowel.' : meet.how !== 'face' && meet.short < 15 ? 'For 15mm and thicker.' : ''), many: true, sizes: [5, 6, 8, 10], size: 'Thickness', start: third([5, 6, 8, 10]), makes: 'slip', buys: 'Loose tenon', tip: 'A slot in each and a tongue between. Near the strength of a tenon.' },
  // Nails
  nail: { name: 'Nails', kind: 'Nail', suits: wood, fits: nailed, many: true, sizes: nails, size: 'Length', start: nailFor, makes: 'into', buys: 'Round wire nail', tip: 'Quick and rough, for frames and formwork.' },
  lost: { name: 'Lost head nails', kind: 'Nail', suits: wood, fits: nailed, many: true, sizes: nails.slice(1, 6), size: 'Length', start: (meet) => near(nails.slice(1, 6), nailFor(meet)), makes: 'into', buys: 'Lost head nail', tip: 'The head goes under the face and is filled.' },
  pin: { name: 'Panel pins', kind: 'Nail', suits: wood, fits: nailed, many: true, sizes: [15, 20, 25, 30, 40, 50], size: 'Length', start: (meet) => near([15, 20, 25, 30, 40, 50], nailFor(meet)), makes: 'into', buys: 'Panel pin', tip: 'Fine nails for thin board, trims and backs.' },
  clout: { name: 'Clout nails', kind: 'Nail', suits: (a, b) => either(isWood, isMetal)(a, b), fits: (meet) => nailed(meet) || (thin(meet) > 1.5 ? 'For metal up to 1.5mm.' : ''), many: true, sizes: [20, 25, 30, 40, 50], size: 'Length', start: () => 30, makes: 'into', buys: 'Clout nail', tip: 'Wide heads that hold thin metal on wood.' },
  staple: { name: 'Staples', kind: 'Nail', suits: wood, fits: (meet) => nailed(meet) || (meet.over.deep > 18 ? 'For a top piece up to 18mm.' : ''), many: true, sizes: [10, 14, 20, 25, 30, 38], size: 'Length', start: (meet) => near([10, 14, 20, 25, 30, 38], meet.over.deep * 2.5), makes: 'into', buys: 'Staple', tip: 'For backs and upholstery frames.' },
  // Glue
  pva: { name: 'Wood glue', kind: 'Glue', suits: wood, makes: 'none', tip: 'Stronger than the wood when it is clamped. Pick the waterproof one outdoors.' },
  pu: { name: 'Polyurethane glue', kind: 'Glue', suits: (a, b) => isWood(a) || isWood(b), makes: 'none', tip: 'Foams into gaps and stands up to weather.' },
  contact: { name: 'Contact glue', kind: 'Glue', suits: (a, b) => isWood(a) || isWood(b), fits: flatOn, makes: 'none', tip: 'Sticks at once. For laminates and thin sheet on board.' },
  hide: { name: 'Hot glue', kind: 'Glue', suits: wood, makes: 'none', tip: 'Holds while something stronger sets. Not for loads.' },
  epoxy: { name: 'Epoxy', kind: 'Glue', suits: (a, b) => a !== 'acrylic' && b !== 'acrylic', makes: 'none', tip: 'Joins nearly anything. Roughen and clean both faces first.' },
  mma: { name: 'Structural acrylic glue', kind: 'Glue', suits: (a, b) => (isMetal(a) || a === 'acrylic') && (isMetal(b) || b === 'acrylic'), makes: 'none', tip: 'Tough and quick on metal, with little cleaning.' },
  tape: { name: 'Bonding tape', kind: 'Glue', suits: (a, b) => !isTimber(a) && !isTimber(b), fits: flatOn, makes: 'none', tip: 'Thick double sided tape. For panels and signs.' },
  silicone: { name: 'Silicone', kind: 'Glue', suits: (a, b) => a === 'glass' || b === 'glass' || stone(a) || stone(b), makes: 'none', tip: 'Seals and gives a little, so stone and glass do not crack.' },
  uv: { name: 'UV glue', kind: 'Glue', suits: (a, b) => (a === 'glass' || b === 'glass') && !isWood(a) && !isWood(b) && !stone(a) && !stone(b), makes: 'none', tip: 'Clear, and set with a lamp. For glass shelves and cases.' },
  solvent: { name: 'Solvent weld', kind: 'Glue', suits: both((one) => one === 'acrylic'), makes: 'none', tip: 'Melts acrylic into itself. Clear, and holds water.' },
  resin: { name: 'Stone resin', kind: 'Glue', suits: both(stone), makes: 'none', tip: 'Tinted to match, so the seam nearly goes.' },
  // Fittings
  bracket: { name: 'Corner bracket', kind: 'Fitting', suits: (a, b) => drills(a) && drills(b), fits: endOn, many: true, sizes: [25, 40, 50, 75, 100], size: 'Leg', start: (meet) => near([25, 40, 50, 75, 100], meet.long), makes: 'none', buys: 'Corner bracket and screws', tip: 'An L in the corner. Easy to fit and to undo.' },
  gusset: { name: 'Gusset plate', kind: 'Fitting', suits: melts, fits: (meet) => (meet.how === 'end' || meet.how === 'cross' ? '' : 'Needs two pieces meeting at an angle.'), many: true, sizes: [50, 75, 100, 150], size: 'Leg', start: () => 75, makes: 'none', tip: 'A triangle welded in the corner, to stop it racking.' },
  mending: { name: 'Joining plate', kind: 'Fitting', suits: (a, b) => drills(a) && drills(b), fits: endToEnd, many: true, sizes: [60, 100, 150, 200], size: 'Length', start: () => 100, makes: 'none', buys: 'Joining plate and screws', tip: 'A flat plate across the seam.' },
  cam: { name: 'Cam and dowel', kind: 'Fitting', suits: both((one) => boardsOf.includes(one)), fits: (meet) => endOn(meet) || (meet.short < 15 ? 'For board of 15mm and thicker.' : ''), many: true, makes: 'none', buys: 'Cam lock and dowel', tip: 'Turn to lock. For flat pack furniture.' },
  spigot: { name: 'Inside sleeve', kind: 'Fitting', suits: metal, fits: (meet) => (meet.how === 'ends' && meet.a.hollow && meet.b.hollow ? '' : 'Needs two tubes end to end.'), sizes: [40, 60, 80, 100], size: 'Length', start: () => 60, makes: 'none', buys: 'Inside sleeve', tip: 'A short tube inside both. Lines them up, then weld or screw.' },
  socket: { name: 'Threaded socket', kind: 'Fitting', suits: metal, fits: (meet) => (meet.how === 'ends' && meet.a.kind === 'pipe' && meet.b.kind === 'pipe' ? '' : 'Needs two pipes end to end.'), makes: 'none', buys: 'Pipe socket', tip: 'Thread on the pipe, screwed into a socket.' },
  flange: { name: 'Bolted flange', kind: 'Fitting', suits: metal, fits: (meet) => (meet.how === 'ends' && meet.a.hollow && meet.b.hollow ? '' : 'Needs two tubes end to end.'), makes: 'none', buys: 'Pair of flanges, bolts and gasket', tip: 'Plates welded to each end and bolted. Comes apart.' },
  clamp: { name: 'Pipe clamp', kind: 'Fitting', suits: metal, fits: (meet) => ([meet.a, meet.b].every((one) => one.kind === 'pipe') ? '' : 'Pipe to pipe only.'), makes: 'none', buys: 'Pipe clamp', tip: 'Grub screws, no welding. For rails and scaffolds.' },
  standoff: { name: 'Standoffs', kind: 'Fitting', suits: (a, b) => ['acrylic', 'glass'].includes(a) || ['acrylic', 'glass'].includes(b), fits: flatOn, many: true, sizes: [12, 15, 19, 25], size: 'Across', start: () => 19, makes: 'none', buys: 'Standoff', tip: 'Holds a panel off the wall. Glass is drilled before it is toughened.' },
  glassclamp: { name: 'Glass clamp', kind: 'Fitting', suits: (a, b) => a === 'glass' || b === 'glass', many: true, makes: 'none', buys: 'Glass clamp', tip: 'Grips the edge on rubber. No holes.' },
  anchor: { name: 'Pins in resin', kind: 'Fitting', suits: (a, b) => stone(a) || stone(b), many: true, sizes: [6, 8, 10], size: 'Across', start: () => 8, makes: 'none', buys: 'Stainless pin and resin', tip: 'Steel pins set in drilled holes. For stone that carries weight.' },
  pads: { name: 'Laid on pads', kind: 'Fitting', suits: (a, b) => stone(a) || stone(b) || a === 'glass' || b === 'glass', fits: flatOn, many: true, makes: 'none', buys: 'Rubber pad', tip: 'Its own weight holds it. Lifts off again.' },
} satisfies Record<string, Fixing>;

export type FixingId = keyof typeof list;
export const fixings: Record<FixingId, Fixing> = list;
export const isFixing = (id: unknown): id is FixingId => typeof id === 'string' && Object.prototype.hasOwnProperty.call(list, id);
const order: Kind[] = ['Weld', 'Cut joint', 'Rivet', 'Bolt and screw', 'Nail', 'Fold', 'Solder', 'Glue', 'Fitting'];
// Everything two materials can be joined with, in groups, and why any of it cannot be done where they meet.
export function waysToJoin(a: Stuff, b: Stuff, meets: Meet[]): { kind: Kind; ways: { id: FixingId; why: string }[] }[] {
  return order.flatMap((kind) => {
    const ways = (Object.keys(fixings) as FixingId[]).filter((id) => fixings[id].kind === kind && fixings[id].suits(a, b)).map((id) => ({ id, why: meets.length ? meets.map((meet) => whyNot(id, meet)).sort((x, y) => x.length - y.length)[0] : '' }));
    return ways.length ? [{ kind, ways: [...ways.filter((one) => !one.why), ...ways.filter((one) => one.why)] }] : [];
  });
}
export const whyNot = (id: FixingId, meet: Meet) => (!fixings[id].suits(meet.a.m, meet.b.m) ? 'Not for these materials.' : meet.how === 'loose' ? atAnAngle(id, meet) : fixings[id].fits?.(meet) ?? '');
// Bent pieces and odd angles: joints that only need the two to touch, and for bent sheet anything that is not cut in.
const simple: FixingId[] = ['fillet', 'stitch', 'tack', 'bevel', 'vee', 'braze', 'silver', 'soft', 'pva', 'pu', 'epoxy', 'mma', 'silicone', 'uv', 'solvent', 'resin', 'bracket', 'gusset', 'glassclamp', 'anchor'];
const cutIn: Fixing['makes'][] = ['tenon', 'housing', 'tongue', 'fingers', 'tails', 'tabs', 'halving', 'mitre', 'scarf', 'slide', 'dowel', 'slip'];
const atAnAngle = (id: FixingId, meet: Meet) => (simple.includes(id) || ([meet.a, meet.b].some((one) => one.kind === 'form') && !cutIn.includes(fixings[id].makes) && fixings[id].kind !== 'Fitting') ? '' : 'Needs the two square to each other.');

export const processes = (a: Stuff, b: Stuff): string[] => (a === 'aluminium' || a === 'copper' ? ['TIG', 'MIG'] : a === 'stainless' || b === 'stainless' ? ['TIG', 'MIG', 'Stick'] : ['MIG', 'Stick', 'TIG', 'Gas']);
export const runs: Record<Run, string> = { round: 'All round', sides: 'Both sides', one: 'One side', stitch: 'Stitched' };
export const clearance: Record<number, number> = { 4: 4.5, 5: 5.5, 6: 6.6, 8: 9, 10: 11, 12: 13.5, 16: 17.5, 20: 22 };
export const tapping: Record<number, number> = { 4: 3.3, 5: 4.2, 6: 5, 8: 6.8, 10: 8.5, 12: 10.2 };
