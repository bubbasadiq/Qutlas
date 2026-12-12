'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { searchProducts, type ProductCard } from '../../lib/shopify';
import { SearchForm } from '../SearchForm';
import CollectionBrowser from '../CollectionBrowser';

export default function SearchResults() {
  const term = (useSearchParams().get('q') ?? '').trim().slice(0, 100);
  const [results, setResults] = useState<{ term: string; products: ProductCard[] } | null>(null);
  const [failedTerm, setFailedTerm] = useState('');

  useEffect(() => {
    if (!term) return;
    let cancelled = false;
    (async () => {
      const products: ProductCard[] = [];
      let after: string | undefined;
      for (let page = 0; page < 4; page += 1) {
        const data = await searchProducts(term, 'featured', after);
        products.push(...data.nodes);
        if (!data.pageInfo.hasNextPage || !data.pageInfo.endCursor) break;
        after = data.pageInfo.endCursor;
      }
      if (!cancelled) setResults({ term, products });
    })().catch(() => { if (!cancelled) setFailedTerm(term); });
    return () => { cancelled = true; };
  }, [term]);

  const current = results && results.term === term ? results.products : null;
  const failed = failedTerm === term && !current;

  return (
    <>
      <header className="shop-collection-head">
        <h1 className="shop-title">{term ? `Results for “${term}”` : 'Search the shop'}</h1>
        <SearchForm key={term} defaultValue={term} />
      </header>
      {term && failed && <p className="product-error" role="alert">Search is not responding right now. Try again in a moment, or <Link href="/shop">browse by department</Link>.</p>}
      {term && !failed && !current && <p className="shop-lead" aria-live="polite">Searching…</p>}
      {current && (current.length ? <CollectionBrowser key={term} products={current} featuredLabel="Best match" /> : (
        <div className="shop-empty">
          <h2>No products match that search</h2>
          <p>Try a shorter word, or the item number printed on the tool. You can also <Link href="/shop">browse by department</Link> or <Link href="/business">ask us to source it</Link>.</p>
        </div>
      ))}
    </>
  );
}
