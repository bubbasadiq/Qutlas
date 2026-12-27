# Accounts, saved drawings and drawing together

Runs at `live.qutlas.com`, apart from the order server, so nothing here can stop an order.

- Each person and each drawing has a small store of its own (Cloudflare Durable Objects). There is no shared database.
- People sign in with an emailed code. Guests join a drawing by its link and need no account.
- Changes are merged value by value (`app/lib/draw/flat.ts`, `together.ts`). Two people changing the very same thing: the last one stays.
- Up to 100 people on one drawing, 500 drawings an account. A deleted drawing can come back for 30 days.

## Switch it on

1. Resend: move to a paid plan first. Codes use the same email allowance as orders, and the free one is 100 a day.
2. Merge. GitHub deploys it with the same Cloudflare secrets as the order server. Or by hand: `pnpm exec wrangler deploy -c live/wrangler.toml`,
   then `pnpm exec wrangler secret put RESEND_API_KEY -c live/wrangler.toml`.
3. Open `https://live.qutlas.com/health`. It should say `"ok":true,"email":true`.
4. Give the site `NEXT_PUBLIC_LIVE_URL=https://live.qutlas.com`: the variable `LIVE_URL` on GitHub, or a line in `.env.production` when Cloudflare
   builds the site. Until then nothing about accounts shows.

To switch it off, take that away and rebuild. Drawings stay on people's devices and online.

It only answers pages on `qutlas.com`, so previews on other addresses cannot sign in.
