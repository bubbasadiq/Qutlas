import { Suspense } from 'react';
import ProjectFromQuery from './ProjectFromQuery';

export const metadata = { title: 'Send a requirement | Qutlas', description: 'Tell us what you need. We reply with a price and delivery date within one working day.' };

export default function ProjectPage() {
  return <Suspense fallback={null}><ProjectFromQuery /></Suspense>;
}
