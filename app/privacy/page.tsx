import Page from '../PageFrame';

export const metadata = { title: 'Privacy | Qutlas', description: 'What personal information Qutlas collects, why, who it is shared with and your rights under the Nigeria Data Protection Act 2023.' };

const email = process.env.NEXT_PUBLIC_BUSINESS_EMAIL || 'hello@qutlas.com';

export default function PrivacyPage() {
  return (
    <Page
      title="Privacy"
      sections={[
        { title: 'The law we follow', body: <p>We handle your personal information in line with the Nigeria Data Protection Act 2023.</p> },
        { title: 'Who we are', body: <p>Qutlas is run by Ladja Steel Limited. We decide how your information is used. Contact us at <a href={`mailto:${email}`}>{email}</a>.</p> },
        { title: 'What we collect', body: <ul>
          <li>Your name, email, phone number and delivery address when you order or ask us for a price.</li>
          <li>What you order or ask for, including drawings, photos and notes you attach.</li>
          <li>How each part of your order was made and measured. The code on a part shows what it is and that it was checked, never who it was made for.</li>
          <li>Payment confirmations from Paystack. We never see or store your card details.</li>
          <li>Basic technical records, such as your browser and the pages you visit, kept by our hosting providers to run the site securely.</li>
        </ul> },
        { title: 'Why we use it', body: <ul>
          <li>To price, make, deliver and support your order, and to reply to your request.</li>
          <li>To keep records the law requires, such as invoices and tax records.</li>
          <li>To prevent fraud and keep the site secure.</li>
        </ul> },
        { title: 'Who we share it with', body: <>
          <p>Only the services that run the site and your order:</p>
          <ul>
            <li>Paystack, to take payment.</li>
            <li>Shopify, for shop orders and checkout.</li>
            <li>Resend and Zoho, to send and receive email.</li>
            <li>Cloudflare and GitHub, to host the site.</li>
            <li>Machine shops and delivery riders, only the details they need to cut and deliver your order.</li>
          </ul>
          <p>Some of these services store data outside Nigeria. We use them because they protect data to recognised standards. We never sell your information.</p>
        </> },
        { title: 'How long we keep it', body: <p>Order records are kept for six years for tax and accounting. Requests that do not become orders are deleted after two years.</p> },
        { title: 'Your rights', body: <>
          <p>You can ask us to show you the information we hold about you, correct it, delete it, stop using it, or send it to you in a common format. You can also withdraw any consent you have given.</p>
          <p>Email <a href={`mailto:${email}`}>{email}</a> and we reply within 30 days. If you are not satisfied, you can complain to the Nigeria Data Protection Commission.</p>
        </> },
        { title: 'Changes', body: <p>We update this page when our practices change. Last updated December 2026.</p> },
      ]}
    />
  );
}
