import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCollection, getMenu, parseSort, shopConfigured } from '../../lib/shopify';
import { Breadcrumbs, departmentsFrom, ProductGrid, ShopUnavailable } from '../components';
import Pager from '../Pager';
import SortSelect from '../SortSelect';

export const revalidate = 300;

type Props = { params: Promise<{ collection: string }>; searchParams: Promise<{ sort?: string; after?: string }> };

export async function generateMetadata({ params }: Props) {
  if (!shopConfigured) return { title: 'Shop | Qutlas' };
  const { collection: handle } = await params;
  const collection = await getCollection(handle, 'featured').catch(() => null);
  return collection ? { title: `${collection.title} | Qutlas`, description: collection.description || `Shop ${collection.title.toLowerCase()} at Qutlas. Prices include 7.5% VAT.` } : { title: 'Shop | Qutlas' };
}

export default async function CollectionPage({ params, searchParams }: Props) {
  if (!shopConfigured) return <ShopUnavailable />;
  const [{ collection: handle }, query] = await Promise.all([params, searchParams]);
  const sort = parseSort(query.sort);
  const [collection, menu] = await Promise.all([getCollection(handle, sort, query.after), getMenu().catch(() => [])]);
  if (!collection) notFound();

  const departments = departmentsFrom(menu);
  const href = `/shop/${handle}`;
  const parent = departments.find((department) => department.children.some((child) => child.href === href));
  const own = departments.find((department) => department.href === href);
  const siblings = own?.children ?? parent?.children ?? [];
  const products = collection.products.nodes;

  return (
    <main className="shop-page">
      <Breadcrumbs trail={[{ label: 'Shop', href: '/shop' }, ...(parent ? [{ label: parent.title, href: parent.href }] : []), { label: collection.title }]} />
      <header className="shop-collection-head">
        <h1 className="shop-title">{collection.title}</h1>
        {collection.description && <p className="shop-lead">{collection.description}</p>}
      </header>

      {siblings.length > 0 && (
        <nav className="shop-chips" aria-label={`${(own ?? parent)?.title} categories`}>
          {parent && <Link href={parent.href}>All {parent.title.toLowerCase()}</Link>}
          {siblings.map((child) => <Link key={child.href} href={child.href} aria-current={child.href === href ? 'page' : undefined}>{child.title}</Link>)}
        </nav>
      )}

      <div className="shop-toolbar">
        <p>{products.length ? (query.after ? 'More products' : `Showing ${products.length}${collection.products.pageInfo.hasNextPage ? '+' : ''} products`) : ''}</p>
        <SortSelect value={sort} />
      </div>

      {products.length ? <ProductGrid products={products} /> : (
        <div className="shop-empty">
          <h2>Nothing here yet</h2>
          <p>We are adding stock to this category. <Link href="/shop">Browse the rest of the shop</Link> or <Link href="/business">ask us to source it</Link>.</p>
        </div>
      )}

      <Pager basePath={href} params={{ sort: query.sort }} pageInfo={collection.products.pageInfo} isFirstPage={!query.after} />
    </main>
  );
}
