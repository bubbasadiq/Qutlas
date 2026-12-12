import Link from 'next/link';
import { formatMoney } from '../lib/money';
import { shopHref, type MenuItem, type ProductCard } from '../lib/shopify';
import ProductImage from './ProductImage';

export function ProductTile({ product, priority = false }: { product: ProductCard; priority?: boolean }) {
  const { minVariantPrice, maxVariantPrice } = product.priceRange;
  const ranged = minVariantPrice.amount !== maxVariantPrice.amount;
  const sku = product.variants.nodes[0]?.sku;
  return (
    <Link className="shop-tile" href={`/shop/products/${product.handle}`}>
      <div className="shop-tile-image"><ProductImage image={product.featuredImage} title={product.title} sku={sku} sizes="(max-width: 720px) 50vw, 25vw" priority={priority} /></div>
      <div className="shop-tile-copy">
        <h3>{product.title}</h3>
        <p className="shop-tile-price">{ranged ? `From ${formatMoney(minVariantPrice)}` : formatMoney(minVariantPrice)}</p>
        {!product.availableForSale && <p className="shop-tile-stock">Sold out</p>}
      </div>
    </Link>
  );
}

export function ProductGrid({ products }: { products: ProductCard[] }) {
  return <div className="shop-grid">{products.map((product, index) => <ProductTile key={product.id} product={product} priority={index < 4} />)}</div>;
}

export function Breadcrumbs({ trail }: { trail: { label: string; href?: string }[] }) {
  return (
    <nav className="shop-breadcrumbs" aria-label="Breadcrumb">
      <ol>{trail.map((item, index) => <li key={item.label + index}>{item.href ? <Link href={item.href}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}</li>)}</ol>
    </nav>
  );
}

export function SearchForm({ defaultValue = '' }: { defaultValue?: string }) {
  return (
    <form className="shop-search" action="/shop/search" role="search">
      <label className="sr-only" htmlFor="shop-search-input">Search the shop</label>
      <input id="shop-search-input" name="q" type="search" defaultValue={defaultValue} placeholder="Search by product name or item number" autoComplete="off" />
      <button type="submit" className="primary-button">Search</button>
    </form>
  );
}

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
