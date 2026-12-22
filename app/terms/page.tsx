import Link from 'next/link';
import Page from '../PageFrame';

export const metadata = { title: 'Terms of sale | Qutlas', description: 'The terms that apply when you buy from Qutlas: prices, payment, steel cut to size, made-to-order work, delivery, returns and refunds.' };

const email = process.env.NEXT_PUBLIC_BUSINESS_EMAIL || 'hello@qutlas.com';

export default function TermsPage() {
  return (
    <Page
      title="Terms of sale"
      intro="These terms apply to everything you buy on qutlas.com from Ladja Steel Limited."
      sections={[
        { title: 'Prices and payment', body: <p>Prices are in naira and include 7.5% VAT. You pay in full when you order, by card, bank transfer or USSD through Paystack. Your order is accepted when payment clears.</p> },
        { title: 'Steel cut to size', body: <>
          <p>The price and delivery date shown before you pay are the ones you get. Your parts are cut to the sizes you entered, and the offcuts come with your order.</p>
          <p>If we cannot buy your steel at the price you paid, we cancel the order and refund you in full.</p>
          <p>Check your sizes before you pay. Parts cut to the sizes you entered cannot be returned because the sizes were wrong.</p>
        </> },
        { title: 'Made-to-order work', body: <p>The price, specification and delivery date are the ones in your written quote. Work starts once the quote is accepted and paid.</p> },
        { title: 'Shop products', body: <p>Shop products carry the manufacturer&apos;s warranty. Delivery fees and times are on the <Link href="/delivery-and-returns">delivery and returns</Link> page.</p> },
        { title: 'Delivery', body: <p>We deliver to the address you give us. Someone must be there to receive the order. Risk in the goods passes to you on delivery or collection.</p> },
        { title: 'Damaged, faulty or wrong items', body: <p>Email <a href={`mailto:${email}`}>{email}</a> within 14 days of delivery with your order number and photos. We replace the item or refund you in full. Cut and made-to-order items can be returned only if they are damaged or not to the agreed size.</p> },
        { title: 'Refunds', body: <p>Refunds go back through Paystack to the card or account you paid with. Your bank decides how long it takes to show.</p> },
        { title: 'Using what you buy', body: <p>We cut and make parts to the sizes and designs you give us or agree with us. You are responsible for checking that a design is safe and suitable for its use, especially anything that carries people or loads. Ask us if a design needs an engineer&apos;s review.</p> },
        { title: 'The law', body: <p>These terms are governed by the laws of the Federal Republic of Nigeria. Nothing in them limits your rights as a consumer under Nigerian law.</p> },
      ]}
    />
  );
}
