import { Suspense } from 'react';
import { shopConfigured } from '../../lib/shopify';
import { Breadcrumbs, ShopUnavailable } from '../components';
import SearchResults from './SearchResults';

export const metadata = { title: 'Search the shop | Qutlas', robots: { index: false } };

export default function SearchPage() {
  if (!shopConfigured) return <ShopUnavailable />;
  return (
    <main className="shop-page">
      <Breadcrumbs trail={[{ label: 'Shop', href: '/shop' }, { label: 'Search' }]} />
      <Suspense fallback={null}><SearchResults /></Suspense>
    </main>
  );
}
