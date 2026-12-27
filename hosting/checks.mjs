// Stops a broken site from being released. `before` checks the settings, `after` checks the built pages.
import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';

const fail = (message) => {
  console.error(`\nStopped: ${message}\n`);
  process.exit(1);
};

const needed = {
  NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN: 'the shop',
  NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'the shop',
  NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY: 'steel payments',
  NEXT_PUBLIC_API_URL: 'orders and forms',
  NEXT_PUBLIC_WHATSAPP_NUMBER: 'WhatsApp',
  NEXT_PUBLIC_BUSINESS_EMAIL: 'email',
};

if (process.argv[2] === 'before') {
  process.loadEnvFile('.env.production'); // values already set by the host win
  const missing = Object.keys(needed).filter((name) => !process.env[name]?.trim());
  if (missing.length) fail(`missing settings: ${missing.map((name) => `${name} (${needed[name]})`).join(', ')}`);
  if (!process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY.trim().startsWith('pk_')) {
    fail('NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY must be the PUBLIC key, starting pk_. Never put the secret key here.');
  }
} else {
  for (const page of ['index', 'shop/index', 'materials/steel/index', 'materials/wood/index', 'cart/index', '404']) {
    if (!existsSync(`out/${page}.html`)) fail(`the page ${page} was not built`);
  }
  const folder = 'out/shop/products';
  const products = existsSync(folder)
    ? readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).length
    : 0;
  if (!products) fail('no shop products were built, so Shopify did not answer. The live site is unchanged.');
  if (readFileSync('out/index.html', 'utf8').includes('localhost')) fail('a page points at a test address');
  rmSync('out/CNAME', { force: true }); // GitHub Pages only
  copyFileSync('hosting/_headers', 'out/_headers');
  console.log(`Ready: ${products} products built.`);
}
