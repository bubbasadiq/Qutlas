import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { addCartLines, createCart, getCart, removeCartLine, ShopifyError, shopConfigured, updateCartLine, type Cart } from '../../lib/shopify';

const COOKIE = 'qutlas_cart';
const MAX_QUANTITY = 999;

async function cartId() {
  return (await cookies()).get(COOKIE)?.value;
}

function respond(cart: Cart | null) {
  const response = NextResponse.json({ cart });
  if (cart) {
    response.cookies.set(COOKIE, cart.id, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30 });
  } else {
    response.cookies.delete(COOKIE);
  }
  return response;
}

function failure(error: unknown) {
  const message = error instanceof ShopifyError ? error.message : 'The cart could not be updated. Try again.';
  return NextResponse.json({ error: message }, { status: error instanceof ShopifyError ? 400 : 500 });
}

function quantityFrom(value: unknown) {
  const quantity = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(quantity) && quantity >= 0 && quantity <= MAX_QUANTITY ? quantity : null;
}

function isGid(value: unknown, type: string): value is string {
  return typeof value === 'string' && value.startsWith(`gid://shopify/${type}/`);
}

export async function GET() {
  if (!shopConfigured) return NextResponse.json({ cart: null });
  const id = await cartId();
  if (!id) return NextResponse.json({ cart: null });
  try {
    return respond(await getCart(id));
  } catch (error) {
    return failure(error);
  }
}

// Add a variant to the cart, creating the cart on first use.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { variantId?: unknown; quantity?: unknown } | null;
  const quantity = quantityFrom(body?.quantity ?? 1);
  if (!isGid(body?.variantId, 'ProductVariant') || !quantity) {
    return NextResponse.json({ error: 'Choose a product option and a quantity of at least 1.' }, { status: 400 });
  }
  const lines = [{ merchandiseId: body.variantId as string, quantity }];
  try {
    const id = await cartId();
    const existing = id ? await getCart(id) : null;
    return respond(existing ? await addCartLines(existing.id, lines) : await createCart(lines));
  } catch (error) {
    return failure(error);
  }
}

// Change a line's quantity. A quantity of 0 removes the line.
export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => null)) as { lineId?: unknown; quantity?: unknown } | null;
  const quantity = quantityFrom(body?.quantity);
  const id = await cartId();
  if (!id || !isGid(body?.lineId, 'CartLine') || quantity === null) {
    return NextResponse.json({ error: 'That cart line could not be found.' }, { status: 400 });
  }
  try {
    return respond(quantity === 0 ? await removeCartLine(id, body.lineId as string) : await updateCartLine(id, body.lineId as string, quantity));
  } catch (error) {
    return failure(error);
  }
}
