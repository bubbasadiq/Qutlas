import Link from 'next/link';
import { formatMoney } from '../lib/money';
import type { ProductCard } from '../lib/shopify';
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

