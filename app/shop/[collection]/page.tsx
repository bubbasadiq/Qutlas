import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCatalogue, getCollectionCards, getMenu, shopConfigured } from '../../lib/shopify';
import CollectionBrowser from '../CollectionBrowser';
import { Breadcrumbs, departmentsFrom, ShopUnavailable } from '../components';

// Built once per deploy from Shopify data; the scheduled rebuild refreshes it.
export const dynamic = 'force-static';

export const dynamicParams = false;

type Props = { params: Promise<{ collection: string }> };

export async function generateStaticParams() {
  if (!shopConfigured) return [{ collection: 'all' }];
  const { collections } = await getCatalogue();
  return collections.map((collection) => ({ collection: collection.handle }));
}

export async function generateMetadata({ params }: Props) {
  if (!shopConfigured) return { title: 'Shop | Qutlas' };
  const { collection: handle } = await params;
  const collection = await getCollectionCards(handle);
  return collection ? { title: `${collection.title} | Qutlas`, description: collection.description || `Shop ${collection.title.toLowerCase()} at Qutlas. Prices include 7.5% VAT, with delivery across Nigeria.` } : { title: 'Shop | Qutlas' };
}

export default async function CollectionPage({ params }: Props) {
  if (!shopConfigured) return <ShopUnavailable />;
  const { collection: handle } = await params;
  const [collection, menu] = await Promise.all([getCollectionCards(handle), getMenu().catch(() => [])]);
  if (!collection) notFound();

  const departments = departmentsFrom(menu);
  const href = `/shop/${handle}`;
  const parent = departments.find((department) => department.children.some((child) => child.href === href));
  const own = departments.find((department) => department.href === href);
  const siblings = own?.children ?? parent?.children ?? [];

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

      {collection.products.length ? <CollectionBrowser products={collection.products} /> : (
        <div className="shop-empty">
          <h2>Nothing here yet</h2>
          <p>We are adding stock to this category. <Link href="/shop">Browse the rest of the shop</Link> or <Link href="/business">ask us to source it</Link>.</p>
        </div>
      )}
    </main>
  );
}
