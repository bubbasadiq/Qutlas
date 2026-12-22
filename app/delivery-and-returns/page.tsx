import Link from 'next/link';
import Page from '../PageFrame';

export const metadata = { title: 'Delivery and returns | Qutlas', description: 'Delivery fees and times, payment, and returns for Qutlas orders.' };

const email = process.env.NEXT_PUBLIC_BUSINESS_EMAIL || 'hello@qutlas.com';

export default function DeliveryPage() {
  return (
    <Page
      title="Delivery and returns"
      sections={[
        { title: 'Shop orders', body: <>
          <p>We deliver anywhere in Nigeria, within 5 working days for items in stock.</p>
          <table className="info-table"><tbody>
            <tr><th scope="row">Under ₦50,000</th><td>₦5,000</td></tr>
            <tr><th scope="row">₦50,000 to ₦299,999</th><td>₦10,000</td></tr>
            <tr><th scope="row">₦300,000 or more</th><td>₦20,000</td></tr>
          </tbody></table>
        </> },
        { title: 'Steel cut to size', body: <p>Delivered in Abuja, or collected, on the date shown before you pay. Outside Abuja, <Link href="/materials/steel">build your cut list</Link> and choose Outside Abuja for a delivery price.</p> },
        { title: 'Made to order', body: <p>Delivered on the date in your quote.</p> },
        { title: 'Payment', body: <p>Card, bank transfer or USSD, through Paystack. Prices are in naira and include VAT.</p> },
        { title: 'Damaged, faulty or wrong items', body: <p>Email <a href={`mailto:${email}`}>{email}</a> within 14 days with your order number and photos. We replace it or refund you in full. Products also carry the manufacturer&apos;s warranty.</p> },
        { title: 'Returns', body: <p>Email us with your order number and the reason before sending anything back. Cut and made-to-order items can only be returned if they are damaged or not to the agreed size.</p> },
        { title: 'Refunds', body: <p>Refunds go back through Paystack to the card or account you paid with. If we cannot buy your steel at the price you paid, we refund you in full. The full terms are in our <Link href="/terms">terms of sale</Link>.</p> },
      ]}
    />
  );
}
