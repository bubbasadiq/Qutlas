import Link from 'next/link';
import { getCollectionCards, getMenu, shopConfigured } from '../lib/shopify';
import { BulkQuoteBand, departmentsFrom, ProductGrid, SearchForm, ShopUnavailable } from './components';

// Built once per deploy from Shopify data; the scheduled rebuild refreshes it.
export const dynamic = 'force-static';

export const metadata = {
  title: 'Shop tools and hardware | Qutlas',
  description: 'Power tools, hand tools, measuring, safety gear and workshop equipment. Prices include 7.5% VAT, with delivery across Nigeria.',
};

const rows = [
  { handle: 'cordless-power-tools', title: 'Cordless power tools' },
  { handle: 'hand-tools', title: 'Hand tools' },
  { handle: 'measuring-and-testing', title: 'Measuring and testing' },
];

export default async function ShopPage() {
  if (!shopConfigured) return <ShopUnavailable />;
  const [menu, ...rowProducts] = await Promise.all([
    getMenu().catch(() => []),
    ...rows.map((row) => getCollectionCards(row.handle, 8).then((collection) => collection?.products ?? [])),
  ]);
  const departments = departmentsFrom(menu);

  return (
    <main className="shop-page">
      <header className="shop-intro">
        <h1 className="shop-title">Tools and hardware for people who build</h1>
        <p className="shop-lead">Prices include 7.5% VAT. Delivery across Nigeria.</p>
        <SearchForm />
      </header>

      {departments.length > 0 && (
        <section className="shop-section" aria-labelledby="departments-title">
          <h2 id="departments-title" className="shop-section-title">Shop by department</h2>
          <div className="shop-departments">
            {departments.map((department) => (
              <div className="shop-department" key={department.href}>
                <h3><Link href={department.href}>{department.title}</Link></h3>
                {department.children.length > 0 && <ul>{department.children.map((child) => <li key={child.href}><Link href={child.href}>{child.title}</Link></li>)}</ul>}
                <Link className="shop-department-all" href={department.href}>Shop all {department.title.toLowerCase()}</Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {rows.map((row, index) => rowProducts[index].length > 0 && (
        <section className="shop-section" key={row.handle} aria-labelledby={`${row.handle}-title`}>
          <div className="shop-section-head">
            <h2 id={`${row.handle}-title`} className="shop-section-title">{row.title}</h2>
            <Link className="shop-section-link" href={`/shop/${row.handle}`}>See all</Link>
          </div>
          <ProductGrid products={rowProducts[index]} />
        </section>
      ))}

      <BulkQuoteBand />
    </main>
  );
}
