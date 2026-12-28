// Public settings read at build time. On GitHub they are repository variables (Settings, Secrets and variables, Actions, Variables).

// WhatsApp number for orders, in international form without + or spaces, for example 2348012345678.
export const whatsappNumber = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '').replace(/\D/g, '');

export function whatsappLink(text: string) {
  return whatsappNumber ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}` : '';
}
