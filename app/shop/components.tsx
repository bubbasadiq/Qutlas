import Link from 'next/link';
import { shopHref, type MenuItem } from '../lib/shopify';
export { ProductGrid } from './ProductGrid';

export function Breadcrumbs({ trail }: { trail: { label: string; href?: string }[] }) {
  return (
    <nav className="shop-breadcrumbs" aria-label="Breadcrumb">
      <ol>{trail.map((item, index) => <li key={item.label + index}>{item.href ? <Link href={item.href}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}</li>)}</ol>
    </nav>
  );
}

export { SearchForm } from './SearchForm';

export function departmentsFrom(menu: MenuItem[]) {
  const shop = menu.find((item) => item.title.toLowerCase() === 'shop');
  return (shop?.items ?? []).map((department) => ({
    title: department.title,
    href: shopHref(department.url),
    children: department.items.map((child) => ({ title: child.title, href: shopHref(child.url) })),
  }));
}

export function ShopUnavailable() {
  return (
    <main className="shop-page">
      <h1 className="shop-title">The shop is being set up</h1>
      <p className="shop-lead">Our product catalogue will be online shortly. For anything you need now, email <a href="mailto:hello@qutlas.com">hello@qutlas.com</a> or <Link href="/business">send a bulk request</Link>.</p>
    </main>
  );
}

export function BulkQuoteBand() {
  return (
    <section className="shop-bulk" aria-labelledby="shop-bulk-title">
      <div>
        <h2 id="shop-bulk-title">Buying for a site or a workshop?</h2>
        <p>Send us your list and quantities. We confirm stock, trade pricing and delivery in one quote.</p>
      </div>
      <Link className="primary-button" href="/business">Request a bulk quote</Link>
    </section>
  );
}
