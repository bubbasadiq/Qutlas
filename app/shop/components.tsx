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
      <p className="shop-lead">Products are on their way. <Link href="/shop/request">Ask for the one you need</Link>.</p>
    </main>
  );
}
