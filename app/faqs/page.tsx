import Link from 'next/link';
import Page from '../PageFrame';

export const metadata = { title: 'Questions | Qutlas', description: 'Answers about prices, delivery, payment, steel cut to size, trade orders and warranty.' };

const email = process.env.NEXT_PUBLIC_BUSINESS_EMAIL || 'hello@qutlas.com';

export default function FaqPage() {
  return (
    <Page
      title="Questions"
      sections={[
        { title: 'How do I get a price?', body: <p>Send us your <Link href="/draw">drawing</Link> or <Link href="/materials/steel">cut list</Link>. We reply within one working day with a price and a date.</p> },
        { title: 'How do I pay?', body: <p>By card, bank transfer or USSD, through Paystack. Prices include 7.5% VAT.</p> },
        { title: 'How much is delivery?', body: <p>Shop orders: from ₦5,000, shown at checkout. Anything we make: it is in your quote. See <Link href="/delivery-and-returns">delivery and returns</Link>.</p> },
        { title: 'Can you cut steel, wood or granite to size?', body: <p>Yes. Send your sizes for <Link href="/materials/steel">steel</Link>, <Link href="/materials/wood">wood</Link> or <Link href="/materials/granite">granite</Link>, and we reply within one working day.</p> },
        { title: 'Can I order just one piece?', body: <p>Yes. Small steel orders are cut together, so each one pays only for its part of the machine.</p> },
        { title: 'What if I do not know which material to use?', body: <p><Link href="/project">Tell us what you want to build</Link> and we suggest one, with a price.</p> },
        { title: 'Can I follow my order?', body: <p>Yes. When we start on it we email you a link that shows each part as it is made and checked. Every part also carries a code you can <Link href="/part">look up</Link>.</p> },
        { title: 'Do I need a drawing?', body: <p>No. Sizes and quantities are enough. A sketch or photo helps if you have one.</p> },
        { title: 'Are your products genuine?', body: <p>Yes. We sell the manufacturers&apos; own ranges, with their item number on every product page.</p> },
        { title: 'Do Jadever batteries fit all Jadever cordless tools?', body: <p>20V batteries (P20S) fit every 20V tool. 12V tools use the S12 battery. Each product page says which one it takes.</p> },
        { title: 'Can I order in bulk?', body: <p>Yes. <Link href="/business">Send your list</Link> and we send one quote with bulk pricing and delivery.</p> },
        { title: 'What about warranty?', body: <p>Products carry the manufacturer&apos;s warranty. If something is faulty, email <a href={`mailto:${email}`}>{email}</a> with your order number and photos.</p> },
      ]}
    />
  );
}
