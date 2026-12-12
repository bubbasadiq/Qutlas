import type { ShopImage } from '../lib/shopify';

export default function ProductImage({ image, title, sku, sizes, priority = false }: { image: ShopImage | null; title: string; sku?: string | null; sizes: string; priority?: boolean }) {
  if (!image) {
    return <div className="shop-image-placeholder" role="img" aria-label={`${title}, photo coming soon`}><span>{sku || 'Photo coming soon'}</span></div>;
  }
  const width = 800;
  const src = `${image.url}${image.url.includes('?') ? '&' : '?'}width=${width}`;
  return <img src={src} alt={image.altText || title} sizes={sizes} loading={priority ? 'eager' : 'lazy'} width={image.width ?? undefined} height={image.height ?? undefined} />;
}
