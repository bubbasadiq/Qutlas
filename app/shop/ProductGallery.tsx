'use client';

import { useState } from 'react';
import type { ShopImage } from '../lib/shopify';
import ProductImage from './ProductImage';

export default function ProductGallery({ images, title, sku }: { images: ShopImage[]; title: string; sku?: string | null }) {
  const [active, setActive] = useState(0);
  const current = images[active] ?? null;
  return (
    <div className="product-gallery">
      <div className="product-gallery-main"><ProductImage image={current} title={title} sku={sku} sizes="(max-width: 900px) 100vw, 50vw" priority /></div>
      {images.length > 1 && (
        <div className="product-gallery-thumbs">
          {images.map((image, index) => (
            <button type="button" key={image.url} aria-label={`Show photo ${index + 1} of ${images.length}`} aria-pressed={index === active} onClick={() => setActive(index)}>
              <img src={`${image.url}${image.url.includes('?') ? '&' : '?'}width=160`} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
