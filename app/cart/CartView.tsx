'use client';

import Link from 'next/link';
import { formatMoney } from '../lib/money';
import ProductImage from '../shop/ProductImage';
import { useCart } from '../shop/ShopifyCart';

export default function CartView() {
  const { cart, ready, busy, error, setQuantity } = useCart();
  const lines = cart?.lines.nodes ?? [];

  if (!ready) return <p className="shop-lead" aria-live="polite">Loading your cart…</p>;

  if (!lines.length) {
    return (
      <div className="cart-empty">
        <h1 className="shop-title">Your cart is empty</h1>
        <p className="shop-lead">Find what you need in the shop, or send us a list for a bulk quote.</p>
        <div className="cart-empty-actions"><Link className="primary-button" href="/shop">Go to the shop</Link><Link className="shop-section-link" href="/business">Request a bulk quote</Link></div>
      </div>
    );
  }

  return (
    <>
      <h1 className="shop-title">Your cart</h1>
      <div className="cart-layout">
        <ul className="cart-lines" aria-busy={busy}>
          {lines.map((line) => {
            const item = line.merchandise;
            const variantName = item.title === 'Default Title' ? null : item.title;
            return (
              <li className="cart-line-item" key={line.id}>
                <Link className="cart-line-image" href={`/shop/products/${item.product.handle}`} tabIndex={-1} aria-hidden="true">
                  <ProductImage image={item.image ?? item.product.featuredImage} title={item.product.title} sku={item.sku} sizes="120px" />
                </Link>
                <div className="cart-line-copy">
                  <h2><Link href={`/shop/products/${item.product.handle}`}>{item.product.title}</Link></h2>
                  <p>{[variantName, item.sku && `Item no. ${item.sku}`].filter(Boolean).join(', ')}</p>
                  <p>{formatMoney(item.price)} each</p>
                  <div className="cart-line-controls">
                    <div className="quantity-stepper small">
                      <button type="button" aria-label={`Decrease quantity of ${item.product.title}`} disabled={busy} onClick={() => setQuantity(line.id, line.quantity - 1)}>−</button>
                      <span aria-label="Quantity">{line.quantity}</span>
                      <button type="button" aria-label={`Increase quantity of ${item.product.title}`} disabled={busy} onClick={() => setQuantity(line.id, line.quantity + 1)}>+</button>
                    </div>
                    <button type="button" className="cart-remove" disabled={busy} onClick={() => setQuantity(line.id, 0)}>Remove</button>
                  </div>
                </div>
                <strong className="cart-line-total">{formatMoney(line.cost.totalAmount)}</strong>
              </li>
            );
          })}
        </ul>

        <aside className="cart-summary" aria-labelledby="cart-summary-title">
          <h2 id="cart-summary-title">Order summary</h2>
          <dl>
            <div><dt>Subtotal</dt><dd>{cart ? formatMoney(cart.cost.subtotalAmount) : ''}</dd></div>
            <div><dt>Delivery</dt><dd>Worked out at checkout</dd></div>
          </dl>
          <p className="cart-note">Prices include 7.5% VAT. Pay by card, bank transfer or USSD through Paystack.</p>
          {error && <p className="product-error" role="alert">{error}</p>}
          <a className={`primary-button cart-checkout ${busy ? 'is-busy' : ''}`} href={cart?.checkoutUrl} aria-disabled={busy}>Check out</a>
          <Link className="shop-section-link" href="/shop">Continue shopping</Link>
        </aside>
      </div>
    </>
  );
}
