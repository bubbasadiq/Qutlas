'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { formatMoney } from '../lib/money';
import type { Product, ProductVariant } from '../lib/shopify';
import { useCart } from './ShopifyCart';

type Props = { product: { title: string; options: Product['options']; variants: ProductVariant[] } };

export default function ProductBuy({ product }: Props) {
  const { add, busy, error } = useCart();
  const realOptions = product.options.filter((option) => !(option.name === 'Title' && option.optionValues.length === 1 && option.optionValues[0].name === 'Default Title'));
  const firstAvailable = product.variants.find((variant) => variant.availableForSale) ?? product.variants[0];
  const [selected, setSelected] = useState<Record<string, string>>(() => Object.fromEntries(firstAvailable?.selectedOptions.map((option) => [option.name, option.value]) ?? []));
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  const variant = useMemo(
    () => product.variants.find((candidate) => candidate.selectedOptions.every((option) => selected[option.name] === option.value)) ?? null,
    [product.variants, selected],
  );

  const canBuy = Boolean(variant?.availableForSale);
  const changeQuantity = (next: number) => { setAdded(false); setQuantity(Math.min(999, Math.max(1, next || 1))); };

  return (
    <div className="product-buy">
      {variant?.sku && <p className="product-sku">Item no. {variant.sku}</p>}
      <p className="product-price">{variant ? formatMoney(variant.price) : 'Choose an option'}</p>
      <p className="product-tax">VAT included</p>
      <p className={`product-stock ${canBuy ? 'in' : 'out'}`}>{!variant ? 'This combination is not available' : canBuy ? 'In stock' : 'Sold out'}</p>

      {realOptions.map((option) => (
        <fieldset className="product-option" key={option.name}>
          <legend>{option.name}: <strong>{selected[option.name]}</strong></legend>
          <div>
            {option.optionValues.map(({ name }) => {
              const match = product.variants.find((candidate) => candidate.selectedOptions.every((item) => (item.name === option.name ? name : selected[item.name]) === item.value));
              return (
                <button type="button" key={name} aria-pressed={selected[option.name] === name} className={match?.availableForSale ? '' : 'unavailable'} onClick={() => { setAdded(false); setSelected((current) => ({ ...current, [option.name]: name })); }}>
                  {name}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}

      <div className="product-actions">
        <div className="quantity-stepper">
          <button type="button" aria-label="Decrease quantity" onClick={() => changeQuantity(quantity - 1)} disabled={quantity <= 1}>−</button>
          <label className="sr-only" htmlFor="product-quantity">Quantity</label>
          <input id="product-quantity" type="number" inputMode="numeric" min={1} max={999} value={quantity} onChange={(event) => changeQuantity(Number(event.target.value))} />
          <button type="button" aria-label="Increase quantity" onClick={() => changeQuantity(quantity + 1)}>+</button>
        </div>
        {variant && !canBuy ? <Link className="primary-button product-add" href={`/shop/request?item=${encodeURIComponent([product.title, variant.sku].filter(Boolean).join(', '))}`}>Find me one</Link> : <button
          type="button"
          className="primary-button product-add"
          disabled={!canBuy || busy}
          onClick={async () => { if (variant && await add(variant.id, quantity)) setAdded(true); }}
        >
          {busy ? 'Adding…' : 'Add to cart'}
        </button>}
      </div>

      <div aria-live="polite">
        {added && !error && <p className="product-added">Added to your cart. <Link href="/cart">View cart and check out</Link></p>}
        {error && <p className="product-error">{error}</p>}
      </div>
    </div>
  );
}
