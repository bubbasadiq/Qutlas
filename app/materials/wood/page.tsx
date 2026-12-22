import { Suspense } from 'react';
import Page from '../../PageFrame';
import WoodForm from './WoodForm';

export const metadata = { title: 'Wood cut to size | Qutlas', description: 'Plywood, boards, panels and beams cut to your sizes. Send your cut list and get a price within one working day.' };

export default function WoodPage() {
  return <Page title="Tell wood where to stop." name="Wood" parent={{ label: 'Materials', href: '/materials' }}><Suspense fallback={null}><WoodForm /></Suspense></Page>;
}
