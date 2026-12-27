# qutlas.com on Cloudflare

GitHub keeps the code. Cloudflare builds it and serves it, using `wrangler.toml` in the top folder.

## Settings on the `qutlas` Worker, Settings, Build

- Build command: `pnpm build:cloudflare`
- Deploy command: `npx wrangler deploy`
- Production branch: `main`
- Build variables:
  - `NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN`: the public token
  - `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY`: the public key, starting `pk_live_`
- The other settings are in `.env.production`.

## Shop refresh

Create a Deploy Hook for `main` in the same place, then save its address as the runtime secret `DEPLOY_HOOK_URL`
(Settings, Variables and Secrets). The Worker calls it every 6 hours. Anyone with the address can start a build,
so treat it as a secret.

## Before the switch

- The test address ends in `workers.dev`. Steel payment and forms do not work there, because the order server only
  answers qutlas.com.
- `https://qutlas.com` moves by adding it as a custom domain on this Worker. `www` needs a redirect rule.
- The old GitHub Pages release stays until the switch is confirmed.

A release stops, leaving the last good site up, if a setting is missing, a test fails or Shopify returns no products.
