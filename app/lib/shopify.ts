// Client for the Shopify Storefront API, used both when the site is built and in the browser.
// Products, prices, stock and checkout live in Shopify; this site only renders them.
// The Storefront public access token is designed to be visible in the browser.

const domain = process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN;
const token = process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN;
const apiVersion = process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_API_VERSION || '2026-10';

export const shopConfigured = Boolean(domain && token);

import type { Money } from './money';
export type { Money };
export type ShopImage = { url: string; altText: string | null; width: number | null; height: number | null };

export type ProductCard = {
  id: string;
  handle: string;
  title: string;
  productType: string;
  availableForSale: boolean;
  featuredImage: ShopImage | null;
  priceRange: { minVariantPrice: Money; maxVariantPrice: Money };
  variants: { nodes: { sku: string | null }[] };
};

export type ProductVariant = {
  id: string;
  title: string;
  sku: string | null;
  availableForSale: boolean;
  price: Money;
  selectedOptions: { name: string; value: string }[];
  image: ShopImage | null;
};

export type Product = Omit<ProductCard, 'variants'> & {
  vendor: string;
  descriptionHtml: string;
  description: string;
  images: { nodes: ShopImage[] };
  options: { name: string; optionValues: { name: string }[] }[];
  variants: { nodes: ProductVariant[] };
  collections: { nodes: { handle: string; title: string }[] };
};

export type PageInfo = { hasNextPage: boolean; endCursor: string | null };

export type CartLine = {
  id: string;
  quantity: number;
  cost: { totalAmount: Money };
  merchandise: {
    id: string;
    title: string;
    sku: string | null;
    price: Money;
    image: ShopImage | null;
    product: { handle: string; title: string; featuredImage: ShopImage | null };
  };
};

export type Cart = {
  id: string;
  checkoutUrl: string;
  totalQuantity: number;
  cost: { subtotalAmount: Money; totalAmount: Money };
  lines: { nodes: CartLine[] };
};

export type MenuItem = { title: string; url: string; items: MenuItem[] };

export { formatMoney } from './money';

export class ShopifyError extends Error {}

type FetchOptions = { variables?: Record<string, unknown> };

async function storefront<T>(query: string, { variables }: FetchOptions = {}): Promise<T> {
  if (!shopConfigured) throw new ShopifyError('The shop is not connected yet.');
  const origin = domain!.startsWith('http') ? domain : `https://${domain}`;
  const response = await fetch(`${origin}/api/${apiVersion}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': token as string,
    },
    body: JSON.stringify({ query, variables }),
    // At build time the response is part of the static page; in the browser (cart, search) it must be live.
    cache: typeof window === 'undefined' ? 'force-cache' : 'no-store',
  });
  const body = (await response.json().catch(() => null)) as { data?: T; errors?: { message: string }[] } | null;
  if (!response.ok || !body || body.errors?.length || !body.data) {
    // Technical detail goes to the console; buyers see a plain message.
    console.error('Shopify Storefront API error', response.status, body?.errors);
    throw new ShopifyError('The shop is not responding right now. Please try again in a moment.');
  }
  return body.data;
}

const IMAGE = 'url altText width height';
const CARD = `
  id handle title productType availableForSale
  featuredImage { ${IMAGE} }
  priceRange { minVariantPrice { amount currencyCode } maxVariantPrice { amount currencyCode } }
  variants(first: 1) { nodes { sku } }
`;

export async function getMenu(handle = 'main-menu'): Promise<MenuItem[]> {
  const data = await storefront<{ menu: { items: MenuItem[] } | null }>(`
    query Menu($handle: String!) {
      menu(handle: $handle) { items { title url items { title url items { title url } } } }
    }`, { variables: { handle } });
  return data.menu?.items ?? [];
}

export type ProductSort = 'featured' | 'price-asc' | 'price-desc' | 'newest' | 'name';

const searchSort: Record<ProductSort, { sortKey: string; reverse: boolean }> = {
  featured: { sortKey: 'RELEVANCE', reverse: false },
  'price-asc': { sortKey: 'PRICE', reverse: false },
  'price-desc': { sortKey: 'PRICE', reverse: true },
  newest: { sortKey: 'CREATED_AT', reverse: true },
  name: { sortKey: 'TITLE', reverse: false },
};

export async function searchProducts(query: string, sort: ProductSort, after?: string) {
  const { sortKey, reverse } = searchSort[sort];
  const data = await storefront<{ products: { pageInfo: PageInfo; nodes: ProductCard[] } }>(`
    query Search($query: String!, $after: String, $sortKey: ProductSortKeys, $reverse: Boolean) {
      products(first: 24, after: $after, query: $query, sortKey: $sortKey, reverse: $reverse) {
        pageInfo { hasNextPage endCursor }
        nodes { ${CARD} }
      }
    }`, { variables: { query, after: after || null, sortKey, reverse } });
  return data.products;
}

// Build time: the whole catalogue in a few large requests, shared by every page in a build worker.

const FULL_PRODUCT = `
  id handle title productType availableForSale vendor descriptionHtml description
  featuredImage { ${IMAGE} }
  priceRange { minVariantPrice { amount currencyCode } maxVariantPrice { amount currencyCode } }
  images(first: 8) { nodes { ${IMAGE} } }
  options { name optionValues { name } }
  variants(first: 30) {
    nodes {
      id title sku availableForSale
      price { amount currencyCode }
      selectedOptions { name value }
      image { ${IMAGE} }
    }
  }
  collections(first: 10) { nodes { handle title } }
`;

export type CollectionSummary = { handle: string; title: string; description: string; productHandles: string[] };

let cataloguePromise: Promise<{ products: Product[]; collections: CollectionSummary[] }> | null = null;

async function loadCatalogue() {
  const products: Product[] = [];
  let after: string | null = null;
  do {
    const data: { products: { pageInfo: PageInfo; nodes: Product[] } } = await storefront(`
      query AllProducts($after: String) {
        products(first: 100, after: $after, sortKey: TITLE) {
          pageInfo { hasNextPage endCursor }
          nodes { ${FULL_PRODUCT} }
        }
      }`, { variables: { after } });
    products.push(...data.products.nodes);
    after = data.products.pageInfo.hasNextPage ? data.products.pageInfo.endCursor : null;
  } while (after);

  const list = await storefront<{ collections: { nodes: { handle: string; title: string; description: string }[] } }>(`
    query AllCollections { collections(first: 100) { nodes { handle title description } } }`);

  const collections: CollectionSummary[] = [];
  for (const collection of list.collections.nodes) {
    const productHandles: string[] = [];
    let cursor: string | null = null;
    do {
      const data: { collection: { products: { pageInfo: PageInfo; nodes: { handle: string }[] } } | null } = await storefront(`
        query CollectionHandles($handle: String!, $after: String) {
          collection(handle: $handle) {
            products(first: 250, after: $after, sortKey: COLLECTION_DEFAULT) { pageInfo { hasNextPage endCursor } nodes { handle } }
          }
        }`, { variables: { handle: collection.handle, after: cursor } });
      productHandles.push(...(data.collection?.products.nodes.map((node) => node.handle) ?? []));
      cursor = data.collection?.products.pageInfo.hasNextPage ? data.collection.products.pageInfo.endCursor : null;
    } while (cursor);
    collections.push({ ...collection, productHandles });
  }
  return { products, collections };
}

export function getCatalogue() {
  if (!cataloguePromise) cataloguePromise = loadCatalogue();
  return cataloguePromise;
}

export function toCard(product: Product): ProductCard {
  return {
    id: product.id,
    handle: product.handle,
    title: product.title,
    productType: product.productType,
    availableForSale: product.availableForSale,
    featuredImage: product.featuredImage,
    priceRange: product.priceRange,
    variants: { nodes: product.variants.nodes.slice(0, 1).map((variant) => ({ sku: variant.sku })) },
  };
}

export async function getCollectionCards(handle: string, limit?: number) {
  const { products, collections } = await getCatalogue();
  const collection = collections.find((item) => item.handle === handle);
  if (!collection) return null;
  const byHandle = new Map(products.map((product) => [product.handle, product]));
  const cards = collection.productHandles.map((productHandle) => byHandle.get(productHandle)).filter((product): product is Product => Boolean(product)).map(toCard);
  return { ...collection, products: limit ? cards.slice(0, limit) : cards };
}

export async function getRelated(product: Product, count = 4) {
  const { products } = await getCatalogue();
  return products.filter((item) => item.productType === product.productType && item.handle !== product.handle).slice(0, count).map(toCard);
}

// Cart. Always uncached: it belongs to one visitor.

const CART = `
  id checkoutUrl totalQuantity
  cost { subtotalAmount { amount currencyCode } totalAmount { amount currencyCode } }
  lines(first: 100) {
    nodes {
      id quantity
      cost { totalAmount { amount currencyCode } }
      merchandise {
        ... on ProductVariant {
          id title sku
          price { amount currencyCode }
          image { ${IMAGE} }
          product { handle title featuredImage { ${IMAGE} } }
        }
      }
    }
  }
`;

type CartPayload = { cart: Cart | null; userErrors: { message: string }[] };

function unwrap(payload: CartPayload) {
  if (payload.userErrors.length) throw new ShopifyError(payload.userErrors.map((error) => error.message).join('; '));
  if (!payload.cart) throw new ShopifyError('The cart could not be updated.');
  return payload.cart;
}

export async function getCart(cartId: string) {
  const data = await storefront<{ cart: Cart | null }>(`query Cart($cartId: ID!) { cart(id: $cartId) { ${CART} } }`, { variables: { cartId } });
  return data.cart;
}

export async function createCart(lines: { merchandiseId: string; quantity: number }[]) {
  const data = await storefront<{ cartCreate: CartPayload }>(`
    mutation CartCreate($lines: [CartLineInput!]) {
      cartCreate(input: { lines: $lines }) { cart { ${CART} } userErrors { message } }
    }`, { variables: { lines } });
  return unwrap(data.cartCreate);
}

export async function addCartLines(cartId: string, lines: { merchandiseId: string; quantity: number }[]) {
  const data = await storefront<{ cartLinesAdd: CartPayload }>(`
    mutation CartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) {
      cartLinesAdd(cartId: $cartId, lines: $lines) { cart { ${CART} } userErrors { message } }
    }`, { variables: { cartId, lines } });
  return unwrap(data.cartLinesAdd);
}

export async function updateCartLine(cartId: string, lineId: string, quantity: number) {
  const data = await storefront<{ cartLinesUpdate: CartPayload }>(`
    mutation CartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!) {
      cartLinesUpdate(cartId: $cartId, lines: $lines) { cart { ${CART} } userErrors { message } }
    }`, { variables: { cartId, lines: [{ id: lineId, quantity }] } });
  return unwrap(data.cartLinesUpdate);
}

export async function removeCartLine(cartId: string, lineId: string) {
  const data = await storefront<{ cartLinesRemove: CartPayload }>(`
    mutation CartLinesRemove($cartId: ID!, $lineIds: [ID!]!) {
      cartLinesRemove(cartId: $cartId, lineIds: $lineIds) { cart { ${CART} } userErrors { message } }
    }`, { variables: { cartId, lineIds: [lineId] } });
  return unwrap(data.cartLinesRemove);
}

// Helpers shared by pages.

export function collectionHandleFromUrl(url: string) {
  const match = /\/collections\/([^/?#]+)/.exec(url);
  return match ? match[1] : null;
}

// Shopify menu URLs point at the old storefront; map them to this site's routes.
export function shopHref(url: string) {
  const collection = collectionHandleFromUrl(url);
  if (collection) return `/shop/${collection}`;
  const product = /\/products\/([^/?#]+)/.exec(url);
  if (product) return `/shop/products/${product[1]}`;
  return url;
}
