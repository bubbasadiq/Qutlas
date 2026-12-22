import { Suspense } from 'react';
import Page from '../../../PageFrame';
import MadeForm from './MadeForm';

export const metadata = { title: 'Steel made to your design | Qutlas', description: 'Gates, frames, brackets and parts made in steel from your drawing, sketch or photo.' };

export default function MadePage() {
  return <Page title="Show steel what to become." name="From a drawing" parent={{ label: 'Steel', href: '/materials/steel' }}><Suspense fallback={null}><MadeForm /></Suspense></Page>;
}
