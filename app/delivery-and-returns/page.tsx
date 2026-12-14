import InfoPage from '../InfoPage';

export const metadata = { title: 'Delivery, payment and returns | Qutlas', description: 'Delivery fees, delivery times, payment options and returns for orders from Qutlas.' };

const email = process.env.NEXT_PUBLIC_BUSINESS_EMAIL || 'hello@qutlas.com';

export default function DeliveryPage() {
  return <InfoPage title="Delivery, payment and returns" action={{ label: 'Continue shopping', href: '/shop' }} sections={[
    { title: 'Delivery fees', body: <>
      <p>We deliver anywhere in Nigeria. The fee depends on the value of your order and is shown at checkout before you pay.</p>
      <table className="info-table"><tbody>
        <tr><th scope="row">Orders under ₦50,000</th><td>₦5,000</td></tr>
        <tr><th scope="row">Orders from ₦50,000 to ₦299,999</th><td>₦10,000</td></tr>
        <tr><th scope="row">Orders of ₦300,000 or more</th><td>₦20,000</td></tr>
      </tbody></table>
      <p>For bulk orders and delivery to site, <a href="/business">ask for a trade quote</a>.</p>
    </> },
    { title: 'Delivery times', body: <p>Products in stock are dispatched within 5 working days of your order. Steel, wood and granite cut to size, and other special orders, are delivered on the date agreed in your quote. We email you dispatch details once your order leaves us.</p> },
    { title: 'Payment', body: <p>Pay at checkout by card, bank transfer or USSD. Payments are processed securely by Paystack. All prices are in naira and include 7.5% VAT.</p> },
    { title: 'Damaged or wrong items', body: <p>If a product arrives damaged or doesn&apos;t match its description, email <a href={`mailto:${email}`}>{email}</a> within 14 days with your order number and photos. We&apos;ll replace it or refund you in full.</p> },
    { title: 'Faulty products', body: <p>Products carry the manufacturer&apos;s warranty. Email us your order number, a description of the fault and photos, and we&apos;ll take it from there.</p> },
    { title: 'Cut-to-size and special orders', body: <p>Steel, wood and granite cut to size, fabricated parts and special orders can&apos;t be returned unless they are damaged or don&apos;t match the agreed specification.</p> },
    { title: 'How to return something', body: <p>Email <a href={`mailto:${email}`}>{email}</a> with your order number and the reason. Please wait for our reply before sending anything back.</p> },
  ]} />;
}
