'use client';

import { useMemo, useState } from 'react';
import type { ProductCard } from '../lib/shopify';
import { ProductGrid } from './ProductGrid';

export type SortKey = 'featured' | 'price-asc' | 'price-desc' | 'name';
const PAGE = 24;

const sortOptions: [SortKey, string][] = [
  ['featured', 'Featured'],
  ['price-asc', 'Price, low to high'],
  ['price-desc', 'Price, high to low'],
  ['name', 'Name, A to Z'],
];

export function sortCards(products: ProductCard[], sort: SortKey) {
  const price = (product: ProductCard) => Number(product.priceRange.minVariantPrice.amount);
  if (sort === 'price-asc') return [...products].sort((a, b) => price(a) - price(b));
  if (sort === 'price-desc') return [...products].sort((a, b) => price(b) - price(a));
  if (sort === 'name') return [...products].sort((a, b) => a.title.localeCompare(b.title));
  return products;
}

export function SortControl({ value, onChange, featuredLabel = 'Featured' }: { value: SortKey; onChange: (value: SortKey) => void; featuredLabel?: string }) {
  return (
    <label className="shop-sort">
      <span>Sort by</span>
      <select value={value} onChange={(event) => onChange(event.target.value as SortKey)}>
        {sortOptions.map(([key, label]) => <option key={key} value={key}>{key === 'featured' ? featuredLabel : label}</option>)}
      </select>
    </label>
  );
}

export default function CollectionBrowser({ products, featuredLabel }: { products: ProductCard[]; featuredLabel?: string }) {
  const [sort, setSort] = useState<SortKey>('featured');
  const [shown, setShown] = useState(PAGE);
  const sorted = useMemo(() => sortCards(products, sort), [products, sort]);
  const visible = sorted.slice(0, shown);

  return (
    <>
      <div className="shop-toolbar">
        <p>{products.length === 1 ? '1 product' : `${products.length} products`}</p>
        <SortControl value={sort} onChange={(value) => { setSort(value); setShown(PAGE); }} featuredLabel={featuredLabel} />
      </div>
      <ProductGrid products={visible} />
      {shown < sorted.length && (
        <div className="shop-pager">
          <p className="shop-pager-count">Showing {visible.length} of {sorted.length}</p>
          <button type="button" className="primary-button" onClick={() => setShown((current) => current + PAGE)}>Show {Math.min(PAGE, sorted.length - shown)} more</button>
        </div>
      )}
    </>
  );
}
