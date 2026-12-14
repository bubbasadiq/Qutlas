// Public settings read at build time. On GitHub they are repository variables (Settings, Secrets and variables, Actions, Variables).

// Paystack public key (pk_live_...). Safe in the browser. Without it, steel orders are sent for confirmation instead of paid on the spot.
export const paystackPublicKey = process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || '';

// WhatsApp number for orders, in international form without + or spaces, for example 2348012345678.
export const whatsappNumber = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '').replace(/\D/g, '');

export function whatsappLink(text: string) {
  return whatsappNumber ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}` : '';
}
