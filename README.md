# Qutlas

The site at qutlas.com: steel, wood and granite cut to size, a tool shop, and Draw it, where people draw a part and get it made.

It is a Next.js site exported as plain files. There is no database and no server behind the pages.

| Part | Where it lives |
| --- | --- |
| Pages | `app/` |
| Steel cut list | `app/lib/steel.ts`, sizes and weights only. Nothing on the site shows a material price: every design is sent for one |
| Steel rates | `app/lib/steel-price.ts`, `steel-rates.ts` and `steel-order.ts`, read by the order server alone. `ONLINE_PRICES` there turns online prices back on |
| Material passports | `app/lib/draw/passport.ts`, shown at `/materials/passports` |
| Tool shop and cart | Shopify, through `app/lib/shopify.ts` |
| Card payments, emails, attached files | the order server in `server/`, on Cloudflare. See `server/README.md` |
| Draw it | `app/draw/` for the screen, `app/lib/draw/` for the sums |
| Recipe book | `app/lib/draw/book/`: a chapter for each kind of thing, `names.ts` for what people call them. A new design needs a `recipe(...)` in a chapter and a line of names, and `tests/book.test.mjs` checks that it can be made |

Programmed steel (`app/lib/draw/program.ts`): what a steel piece must do, the steel and heat that do it, and the hardness that should come out. The sum is published and used unchanged. `/materials/programmed` shows it beside published tests, and the part record keeps what the workshop measures.

## How Draw it works

Everything runs on the visitor's device. Nothing is sent anywhere until they ask for a price or order.

1. `read.ts` turns plain words into a design and its sizes. `link.ts` turns a design into an address and back.
2. `models.ts` holds the ready designs. Each one adds pieces to a `Job` (`job.ts`), which applies changes made by hand and writes the cut list.
3. `solid.ts` says where each piece stands and what shape it is. Everything after this reads from it.
4. `kernel.ts` makes real solids with Manifold: joining, cutting through, rounding edges, finding clashes, checking someone's own STL.
5. `skin.ts` turns the kernel's triangles back into flat faces and true curves, for `step.ts`. `files.ts` writes the PDF, the DXF and the cut list.

The kernel is fetched only when a drawing needs it, and runs in the background (`app/draw/kernel-worker.ts`).
Sizes are in millimetres. In a drawing x runs left to right, y up and z away from you. The kernel, STEP and the 3D view have z coming towards you, and `standing()` in `solid.ts` is the one place that turns it round.

## Working on it

```
pnpm install
pnpm dev
```

Before sending a change:

```
pnpm lint
pnpm exec tsc --noEmit
pnpm test
pnpm build
```

Settings are listed in `.env.example`. Secret keys never go in the site or in this repository.

Merging to `main` puts the site live.
