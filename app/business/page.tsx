import Page from '../PageFrame';

const businessEmail = process.env.NEXT_PUBLIC_BUSINESS_EMAIL || 'hello@qutlas.com';

export const metadata = {
  title: 'Trade accounts | Qutlas',
  description: 'One quote for your whole list, pricing for bulk and repeat orders, and delivery to site.',
};

export default function BusinessPage() {
  return (
    <Page
      title="Trade accounts"
      intro="For contractors, factories and companies buying in volume."
      action={{ label: 'Send your list', href: `/project?startMode=drawing&brief=${encodeURIComponent('Trade order: ')}` }}
      secondary={{ label: 'Email us', href: `mailto:${businessEmail}?subject=${encodeURIComponent('Trade account')}` }}
      sections={[
        { title: 'What you get', body: <ul><li>One quote for your whole list: steel, cut parts and shop items together</li><li>Pricing for bulk and repeat orders</li><li>Delivery to site</li></ul> },
        { title: 'How to start', body: <p>Send your list with sizes and quantities, or attach your bill of quantities. We reply within one working day.</p> },
      ]}
    />
  );
}
