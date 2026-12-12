// Server-side client for the Shopify Storefront API.
// Products, prices, stock and checkout live in Shopify; this site only renders them.

const domain = process.env.SHOPIFY_STORE_DOMAIN;
const token = process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;
const apiVersion = process.env.SHOPIFY_STOREFRONT_API_VERSION || '2026-10';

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

type FetchOptions = { variables?: Record<string, unknown>; revalidate?: number | false; tags?: string[] };

async function storefront<T>(query: string, { variables, revalidate = 300, tags }: FetchOptions = {}): Promise<T> {
  if (!shopConfigured) throw new ShopifyError('The shop is not connected yet.');
  const origin = domain!.startsWith('http') ? domain : `https://${domain}`;
  const response = await fetch(`${origin}/api/${apiVersion}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': token as string,
    },
    body: JSON.stringify({ query, variables }),
    ...(revalidate === false ? { cache: 'no-store' as const } : { next: { revalidate, tags } }),
  });
  const body = (await response.json().catch(() => null)) as { data?: T; errors?: { message: string }[] } | null;
  if (!response.ok || !body || body.errors?.length || !body.data) {
    throw new ShopifyError(body?.errors?.map((error) => error.message).join('; ') || `Shopify returned ${response.status}.`);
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
    }`, { variables: { handle }, tags: ['menu'] });
  return data.menu?.items ?? [];
}

export type ProductSort = 'featured' | 'price-asc' | 'price-desc' | 'newest' | 'name';

const collectionSort: Record<ProductSort, { sortKey: string; reverse: boolean }> = {
  featured: { sortKey: 'COLLECTION_DEFAULT', reverse: false },
  'price-asc': { sortKey: 'PRICE', reverse: false },
  'price-desc': { sortKey: 'PRICE', reverse: true },
  newest: { sortKey: 'CREATED', reverse: true },
  name: { sortKey: 'TITLE', reverse: false },
};

const searchSort: Record<ProductSort, { sortKey: string; reverse: boolean }> = {
  featured: { sortKey: 'RELEVANCE', reverse: false },
  'price-asc': { sortKey: 'PRICE', reverse: false },
  'price-desc': { sortKey: 'PRICE', reverse: true },
  newest: { sortKey: 'CREATED_AT', reverse: true },
  name: { sortKey: 'TITLE', reverse: false },
};

export function parseSort(value: string | string[] | undefined): ProductSort {
  const sort = Array.isArray(value) ? value[0] : value;
  return sort && sort in collectionSort ? (sort as ProductSort) : 'featured';
}

export async function getCollection(handle: string, sort: ProductSort, after?: string) {
  const { sortKey, reverse } = collectionSort[sort];
  const data = await storefront<{
    collection: {
      title: string;
      description: string;
      image: ShopImage | null;
      products: { pageInfo: PageInfo; nodes: ProductCard[] };
    } | null;
  }>(`
    query Collection($handle: String!, $after: String, $sortKey: ProductCollectionSortKeys, $reverse: Boolean) {
      collection(handle: $handle) {
        title description image { ${IMAGE} }
        products(first: 24, after: $after, sortKey: $sortKey, reverse: $reverse) {
          pageInfo { hasNextPage endCursor }
          nodes { ${CARD} }
        }
      }
    }`, { variables: { handle, after: after || null, sortKey, reverse }, tags: ['products'] });
  return data.collection;
}

export async function searchProducts(query: string, sort: ProductSort, after?: string) {
  const { sortKey, reverse } = searchSort[sort];
  const data = await storefront<{ products: { pageInfo: PageInfo; nodes: ProductCard[] } }>(`
    query Search($query: String!, $after: String, $sortKey: ProductSortKeys, $reverse: Boolean) {
      products(first: 24, after: $after, query: $query, sortKey: $sortKey, reverse: $reverse) {
        pageInfo { hasNextPage endCursor }
        nodes { ${CARD} }
      }
    }`, { variables: { query, after: after || null, sortKey, reverse }, revalidate: 60, tags: ['products'] });
  return data.products;
}

export async function getCollectionProducts(handle: string, count: number) {
  const data = await storefront<{ collection: { products: { nodes: ProductCard[] } } | null }>(`
    query CollectionProducts($handle: String!, $count: Int!) {
      collection(handle: $handle) { products(first: $count) { nodes { ${CARD} } } }
    }`, { variables: { handle, count }, tags: ['products'] });
  return data.collection?.products.nodes ?? [];
}

export async function getProduct(handle: string) {
  const data = await storefront<{ product: Product | null }>(`
    query Product($handle: String!) {
      product(handle: $handle) {
        ${CARD.replace('variants(first: 1) { nodes { sku } }', '')}
        vendor descriptionHtml description
        images(first: 10) { nodes { ${IMAGE} } }
        options { name optionValues { name } }
        variants(first: 100) {
          nodes {
            id title sku availableForSale
            price { amount currencyCode }
            selectedOptions { name value }
            image { ${IMAGE} }
          }
        }
        collections(first: 10) { nodes { handle title } }
      }
    }`, { variables: { handle }, tags: ['products'] });
  return data.product;
}

export async function getRecommendations(productId: string) {
  const data = await storefront<{ productRecommendations: ProductCard[] | null }>(`
    query Recommendations($productId: ID!) {
      productRecommendations(productId: $productId) { ${CARD} }
    }`, { variables: { productId }, tags: ['products'] });
  return (data.productRecommendations ?? []).slice(0, 4);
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
  const data = await storefront<{ cart: Cart | null }>(`query Cart($cartId: ID!) { cart(id: $cartId) { ${CART} } }`, { variables: { cartId }, revalidate: false });
  return data.cart;
}

export async function createCart(lines: { merchandiseId: string; quantity: number }[]) {
  const data = await storefront<{ cartCreate: CartPayload }>(`
    mutation CartCreate($lines: [CartLineInput!]) {
      cartCreate(input: { lines: $lines }) { cart { ${CART} } userErrors { message } }
    }`, { variables: { lines }, revalidate: false });
  return unwrap(data.cartCreate);
}

export async function addCartLines(cartId: string, lines: { merchandiseId: string; quantity: number }[]) {
  const data = await storefront<{ cartLinesAdd: CartPayload }>(`
    mutation CartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) {
      cartLinesAdd(cartId: $cartId, lines: $lines) { cart { ${CART} } userErrors { message } }
    }`, { variables: { cartId, lines }, revalidate: false });
  return unwrap(data.cartLinesAdd);
}

export async function updateCartLine(cartId: string, lineId: string, quantity: number) {
  const data = await storefront<{ cartLinesUpdate: CartPayload }>(`
    mutation CartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!) {
      cartLinesUpdate(cartId: $cartId, lines: $lines) { cart { ${CART} } userErrors { message } }
    }`, { variables: { cartId, lines: [{ id: lineId, quantity }] }, revalidate: false });
  return unwrap(data.cartLinesUpdate);
}

export async function removeCartLine(cartId: string, lineId: string) {
  const data = await storefront<{ cartLinesRemove: CartPayload }>(`
    mutation CartLinesRemove($cartId: ID!, $lineIds: [ID!]!) {
      cartLinesRemove(cartId: $cartId, lineIds: $lineIds) { cart { ${CART} } userErrors { message } }
    }`, { variables: { cartId, lineIds: [lineId] }, revalidate: false });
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
