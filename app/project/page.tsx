import { Suspense } from 'react';
import Page from '../PageFrame';
import OpenForm from './OpenForm';

export const metadata = { title: 'Not sure what to use? | Qutlas', description: 'Tell us what you want to build. We suggest the material and price it within one working day.' };

export default function ProjectPage() {
  return <Page title="Tell us the job. We pick the material." name="Not sure"><Suspense fallback={null}><OpenForm /></Suspense></Page>;
}
