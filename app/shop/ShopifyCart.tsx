'use client';

import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { addCartLines, createCart, getCart, removeCartLine, updateCartLine, type Cart } from '../lib/shopify';

type CartContextValue = {
  cart: Cart | null;
  ready: boolean;
  busy: boolean;
  error: string;
  add: (variantId: string, quantity: number) => Promise<boolean>;
  setQuantity: (lineId: string, quantity: number) => Promise<void>;
};

const CartContext = createContext<CartContextValue | null>(null);

const CART_KEY = 'qutlas-cart-id';

function storedCartId() {
  try { return window.localStorage.getItem(CART_KEY); } catch { return null; }
}

function storeCartId(id: string | null) {
  try {
    if (id) window.localStorage.setItem(CART_KEY, id);
    else window.localStorage.removeItem(CART_KEY);
  } catch {
    // The cart still works for this visit when browser storage is blocked.
  }
}

const message = (error: unknown) => error instanceof Error && error.message ? error.message : 'The cart could not be updated. Try again.';

export function ShopifyCartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const id = storedCartId();
    (id ? getCart(id) : Promise.resolve(null))
      .then((loaded) => {
        if (cancelled) return;
        // A cart that has been checked out or has expired comes back empty; start fresh next time.
        if (id && !loaded) storeCartId(null);
        setCart(loaded);
      })
      .catch(() => { /* An unreachable cart shows as empty; adding an item retries. */ })
      .finally(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, []);

  const run = useCallback(async (change: () => Promise<Cart>) => {
    setBusy(true);
    setError('');
    try {
      const updated = await change();
      storeCartId(updated.id);
      setCart(updated);
      return true;
    } catch (failure) {
      setError(message(failure));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const add = useCallback((variantId: string, quantity: number) => run(async () => {
    const lines = [{ merchandiseId: variantId, quantity }];
    const id = storedCartId();
    const existing = id ? await getCart(id).catch(() => null) : null;
    return existing ? addCartLines(existing.id, lines) : createCart(lines);
  }), [run]);

  const setQuantity = useCallback(async (lineId: string, quantity: number) => {
    const id = cart?.id;
    if (!id) return;
    await run(() => (quantity <= 0 ? removeCartLine(id, lineId) : updateCartLine(id, lineId, Math.min(999, quantity))));
  }, [cart?.id, run]);

  return <CartContext.Provider value={{ cart, ready, busy, error, add, setQuantity }}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used inside ShopifyCartProvider.');
  return context;
}

export function HeaderCartLink({ onClick }: { onClick?: () => void }) {
  const { cart } = useCart();
  const count = cart?.totalQuantity ?? 0;
  return (
    <Link className="header-cart" href="/cart" onClick={onClick} aria-label={count ? `Cart, ${count} item${count === 1 ? '' : 's'}` : 'Cart, empty'}>
      <svg viewBox="0 0 24 24" width="27" height="27" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 4h2l2.2 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.2L20.5 8H6.2" />
        <circle cx="9.5" cy="20" r="1.2" /><circle cx="17" cy="20" r="1.2" />
      </svg>
      {count > 0 && <span className="header-cart-count">{count > 99 ? '99+' : count}</span>}
    </Link>
  );
}
