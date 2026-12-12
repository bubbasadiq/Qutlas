import Link from 'next/link';
import { parseSort, searchProducts, shopConfigured } from '../../lib/shopify';
import { Breadcrumbs, ProductGrid, SearchForm, ShopUnavailable } from '../components';
import Pager from '../Pager';
import SortSelect from '../SortSelect';

export const metadata = { title: 'Search the shop | Qutlas', robots: { index: false } };

type Props = { searchParams: Promise<{ q?: string; sort?: string; after?: string }> };

export default async function SearchPage({ searchParams }: Props) {
  if (!shopConfigured) return <ShopUnavailable />;
  const query = await searchParams;
  const term = (query.q ?? '').trim().slice(0, 100);
  const sort = parseSort(query.sort);
  const results = term ? await searchProducts(term, sort, query.after) : null;

  return (
    <main className="shop-page">
      <Breadcrumbs trail={[{ label: 'Shop', href: '/shop' }, { label: 'Search' }]} />
      <header className="shop-collection-head">
        <h1 className="shop-title">{term ? `Results for “${term}”` : 'Search the shop'}</h1>
        <SearchForm defaultValue={term} />
      </header>
      {results && (
        <>
          <div className="shop-toolbar">
            <p>{results.nodes.length ? `${results.nodes.length}${results.pageInfo.hasNextPage ? '+' : ''} products` : ''}</p>
            {results.nodes.length > 0 && <SortSelect value={sort} featuredLabel="Best match" />}
          </div>
          {results.nodes.length ? <ProductGrid products={results.nodes} /> : (
            <div className="shop-empty">
              <h2>No products match that search</h2>
              <p>Try a shorter word, or the item number printed on the tool. You can also <Link href="/shop">browse by department</Link> or <Link href="/business">ask us to source it</Link>.</p>
            </div>
          )}
          <Pager basePath="/shop/search" params={{ q: term, sort: query.sort }} pageInfo={results.pageInfo} isFirstPage={!query.after} />
        </>
      )}
    </main>
  );
}
