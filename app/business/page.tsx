import { Suspense } from 'react';
import Page from '../PageFrame';
import TradeForm from './TradeForm';

export const metadata = { title: 'Trade quotes | Qutlas', description: 'One quote for your whole list: steel, wood, granite and tools, with bulk pricing and delivery to site.' };

export default function BusinessPage() {
  return <Page title="Tell us the whole job." name="Trade quotes"><Suspense fallback={null}><TradeForm /></Suspense></Page>;
}
