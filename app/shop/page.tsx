import Link from 'next/link';
import { getHomeData } from '../lib/home';
import { shopConfigured } from '../lib/shopify';
import { ProductGrid, SearchForm, ShopUnavailable } from './components';
import ProductImage from './ProductImage';

// Built once per deploy from Shopify data; the scheduled rebuild refreshes it.
export const dynamic = 'force-static';

export const metadata = {
  title: 'Shop tools and hardware | Qutlas',
  description: 'Power tools, hand tools, measuring, safety gear and workshop equipment. Prices include 7.5% VAT, with delivery across Nigeria.',
};

export default async function ShopPage() {
  if (!shopConfigured) return <ShopUnavailable />;
  const data = await getHomeData();

  return (
    <main className="shop-page">
      <header className="shop-intro">
        <h1 className="shop-title">What tool do you need?</h1>
        <SearchForm />
      </header>
      {data && data.departments.length > 0 && (
        <ul className="departments" aria-label="Departments">
          {data.departments.map((department) => (
            <li key={department.href}>
              <Link href={department.href}><span className="department-image"><ProductImage image={department.image} title="" sku={null} sizes="(max-width: 720px) 50vw, 33vw" /></span><strong>{department.title}</strong></Link>
            </li>
          ))}
        </ul>
      )}
      {data?.rows[0] && (
        <section className="shop-section" aria-labelledby="row-title">
          <div className="home-shop-head"><h2 id="row-title">{data.rows[0].title}</h2><Link className="secondary-button" href={`/shop/${data.rows[0].handle}`}>See all</Link></div>
          <ProductGrid products={data.rows[0].products} />
        </section>
      )}
      <p className="shop-ask"><Link href="/shop/request">Cannot find it? Ask us</Link></p>
    </main>
  );
}
