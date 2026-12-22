import { Suspense } from 'react';
import Page from '../../PageFrame';
import GraniteForm from './GraniteForm';

export const metadata = { title: 'Granite worktops, steps and floors | Qutlas', description: 'Granite cut and finished to fit. Send your sizes and get a price and date within one working day.' };

export default function GranitePage() {
  return <Page title="Tell granite where to fit." name="Granite" parent={{ label: 'Materials', href: '/materials' }}><Suspense fallback={null}><GraniteForm /></Suspense></Page>;
}
