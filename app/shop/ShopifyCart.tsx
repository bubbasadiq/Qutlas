'use client';

import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Cart } from '../lib/shopify';

type CartContextValue = {
  cart: Cart | null;
  ready: boolean;
  busy: boolean;
  error: string;
  add: (variantId: string, quantity: number) => Promise<boolean>;
  setQuantity: (lineId: string, quantity: number) => Promise<void>;
};

const CartContext = createContext<CartContextValue | null>(null);

async function send(method: 'GET' | 'POST' | 'PATCH', body?: unknown) {
  const response = await fetch('/api/cart', {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const result = (await response.json().catch(() => null)) as { cart?: Cart | null; error?: string } | null;
  if (!response.ok || !result) throw new Error(result?.error || 'The cart could not be updated. Try again.');
  return result.cart ?? null;
}

export function ShopifyCartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    send('GET')
      .then((loaded) => { if (!cancelled) setCart(loaded); })
      .catch(() => { /* An unreachable cart shows as empty; adding an item retries. */ })
      .finally(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, []);

  const run = useCallback(async (method: 'POST' | 'PATCH', body: unknown) => {
    setBusy(true);
    setError('');
    try {
      setCart(await send(method, body));
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The cart could not be updated. Try again.');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const add = useCallback((variantId: string, quantity: number) => run('POST', { variantId, quantity }), [run]);
  const setQuantity = useCallback(async (lineId: string, quantity: number) => { await run('PATCH', { lineId, quantity }); }, [run]);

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
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 4h2l2.2 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.2L20.5 8H6.2" />
        <circle cx="9.5" cy="20" r="1.2" /><circle cx="17" cy="20" r="1.2" />
      </svg>
      {count > 0 && <span className="header-cart-count">{count > 99 ? '99+' : count}</span>}
    </Link>
  );
}
