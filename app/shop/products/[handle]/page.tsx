import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCatalogue, getMenu, getRelated, shopConfigured } from '../../../lib/shopify';
import { Breadcrumbs, departmentsFrom, ProductGrid, ShopUnavailable } from '../../components';
import ProductBuy from '../../ProductBuy';
import ProductGallery from '../../ProductGallery';

// Built once per deploy from Shopify data; the scheduled rebuild refreshes it.
export const dynamic = 'force-static';

export const dynamicParams = false;

// The item number already shows beside the price, so drop the closing "Jadever item no. X." line.
function withoutItemNumber(html: string) {
  return html.replace(/<p>\s*\w+ item no\. [^<]*<\/p>\s*$/i, '');
}

export async function generateStaticParams() {
  if (!shopConfigured) return [{ handle: 'unavailable' }];
  const { products } = await getCatalogue();
  return products.map((product) => ({ handle: product.handle }));
}

async function getProduct(handle: string) {
  const { products } = await getCatalogue();
  return products.find((product) => product.handle === handle) ?? null;
}

type Props = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Props) {
  if (!shopConfigured) return { title: 'Shop | Qutlas' };
  const { handle } = await params;
  const product = await getProduct(handle);
  if (!product) return { title: 'Product not found | Qutlas' };
  const description = product.description.slice(0, 155);
  return {
    title: `${product.title} | Qutlas`,
    description,
    openGraph: { title: product.title, description, images: product.featuredImage ? [product.featuredImage.url] : [] },
  };
}

export default async function ProductPage({ params }: Props) {
  if (!shopConfigured) return <ShopUnavailable />;
  const { handle } = await params;
  const product = await getProduct(handle);
  if (!product) notFound();

  const [menu, recommendations] = await Promise.all([getMenu().catch(() => []), getRelated(product)]);
  const departments = departmentsFrom(menu);
  const collectionHandles = new Set(product.collections.nodes.map((collection) => `/shop/${collection.handle}`));
  const department = departments.find((item) => collectionHandles.has(item.href));
  const category = department?.children.find((child) => collectionHandles.has(child.href));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    sku: product.variants.nodes[0]?.sku ?? undefined,
    brand: { '@type': 'Brand', name: product.vendor },
    image: product.images.nodes.map((image) => image.url),
    description: product.description,
    offers: product.variants.nodes.map((variant) => ({
      '@type': 'Offer',
      sku: variant.sku ?? undefined,
      price: variant.price.amount,
      priceCurrency: variant.price.currencyCode,
      availability: variant.availableForSale ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    })),
  };

  return (
    <main className="shop-page">
      <Breadcrumbs trail={[
        { label: 'Shop', href: '/shop' },
        ...(department ? [{ label: department.title, href: department.href }] : []),
        ...(category ? [{ label: category.title, href: category.href }] : []),
        { label: product.title },
      ]} />

      <div className="product-layout">
        <ProductGallery images={product.images.nodes} title={product.title} sku={product.variants.nodes[0]?.sku} />
        <div className="product-summary">
          <h1 className="product-title">{product.title}</h1>
          <ProductBuy product={{ title: product.title, options: product.options, variants: product.variants.nodes }} />
          <ul className="product-promises">
            <li><strong>Delivery across Nigeria</strong> from ₦5,000, shown at checkout. <Link href="/delivery-and-returns">Delivery details</Link></li>
            <li><strong>Pay by card, transfer or USSD</strong>, secured by Paystack.</li>
            <li><strong>Damaged or wrong item?</strong> Replaced or refunded within 14 days.</li>
          </ul>
          <p className="product-bulk">Buying 10 or more? <Link href="/business">Request a trade quote</Link></p>
        </div>
      </div>

      <section className="product-details" aria-labelledby="product-details-title">
        <h2 id="product-details-title" className="sr-only">Product details</h2>
        <div className="product-description" dangerouslySetInnerHTML={{ __html: withoutItemNumber(product.descriptionHtml) }} />
      </section>

      {recommendations.length > 0 && (
        <section className="shop-section" aria-labelledby="related-title">
          <h2 id="related-title" className="shop-section-title">You may also need</h2>
          <ProductGrid products={recommendations} />
        </section>
      )}

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
    </main>
  );
}
