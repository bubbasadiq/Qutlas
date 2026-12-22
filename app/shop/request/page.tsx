import { Suspense } from 'react';
import Page from '../../PageFrame';
import FindForm from './FindForm';

export const metadata = { title: 'Ask for a product | Qutlas', description: 'Cannot find a tool or part in the shop? Ask us to find it.' };

export default function RequestProductPage() {
  return <Page title="Tell us what is missing." name="Ask for a product" parent={{ label: 'Shop', href: '/shop' }}><Suspense fallback={null}><FindForm /></Suspense></Page>;
}
