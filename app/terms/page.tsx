import Link from 'next/link';
import Page from '../PageFrame';

export const metadata = { title: 'Terms of sale | Qutlas', description: 'The terms that apply when you buy from Qutlas: prices, payment, work made to order, delivery, returns and refunds.' };

const email = process.env.NEXT_PUBLIC_BUSINESS_EMAIL || 'hello@qutlas.com';

export default function TermsPage() {
  return (
    <Page
      title="Terms of sale"
      sections={[
        { title: 'Who you buy from', body: <p>Ladja Steel Limited. These terms apply to everything you buy on qutlas.com.</p> },
        { title: 'Prices and payment', body: <p>Prices are in naira and include 7.5% VAT. You pay in full, by card, bank transfer or USSD through Paystack: in the shop when you order, and for anything we make once you accept our quote. Your order is accepted when payment clears.</p> },
        { title: 'Cut to size and made to order', body: <>
          <p>You send us a cut list, a drawing or a description, and we send you a written quote. The price, the specification and the delivery date in the quote are the ones you get. Work starts once you accept it and pay.</p>
          <p>If we cannot buy the material at the price you paid, we cancel the order and refund you in full.</p>
          <p>Check your sizes before you accept. Parts made to the sizes in your quote cannot be returned because the sizes were wrong. Offcuts from steel cut to size come with your order.</p>
        </> },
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
