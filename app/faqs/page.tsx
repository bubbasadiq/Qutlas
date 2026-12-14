import InfoPage from '../InfoPage';

export const metadata = { title: 'Questions | Qutlas', description: 'Answers about prices, delivery, payment, warranty, bulk orders and steel cut to size at Qutlas.' };

const email = process.env.NEXT_PUBLIC_BUSINESS_EMAIL || 'hello@qutlas.com';

export default function FaqPage() {
  return <InfoPage title="Questions" action={{ label: 'Go to the shop', href: '/shop' }} sections={[
    { title: 'Are your products genuine?', body: <p>Yes. We sell products from the manufacturers&apos; own ranges, Jadever and Liper, with the manufacturer&apos;s item number on every product page.</p> },
    { title: 'Do prices include VAT?', body: <p>Yes. Every price on the site includes 7.5% VAT.</p> },
    { title: 'How much is delivery?', body: <p>₦5,000 for orders under ₦50,000, ₦10,000 up to ₦299,999, and ₦20,000 from ₦300,000. See <a href="/delivery-and-returns">delivery, payment and returns</a>.</p> },
    { title: 'How do I pay?', body: <p>By card, bank transfer or USSD at checkout, secured by Paystack.</p> },
    { title: 'Do Jadever batteries fit all Jadever cordless tools?', body: <p>Jadever 20V batteries (P20S) fit every tool on the P20S 20V platform. The 12V tools use the S12 battery. Each cordless product page says which platform it uses and whether a battery and charger are in the box.</p> },
    { title: 'Can I order in bulk?', body: <p>Yes. Send your list with item numbers and quantities through a <a href="/business">trade quote</a> and we&apos;ll confirm stock, pricing and delivery.</p> },
    { title: 'Can you cut steel, wood or granite to size?', body: <p>Yes. Ladja Steel&apos;s workshop in Abuja cuts, bends and fabricates to your specification. <a href="/project">Request a quote</a> and we reply within one working day.</p> },
    { title: 'Do I need a drawing for a quote?', body: <p>No. Sizes and quantities are enough. A drawing, sketch or photo helps if you have one.</p> },
    { title: 'What about warranty?', body: <p>Products carry the manufacturer&apos;s warranty. If something is faulty, email <a href={`mailto:${email}`}>{email}</a> with your order number and photos.</p> },
  ]} />;
}
