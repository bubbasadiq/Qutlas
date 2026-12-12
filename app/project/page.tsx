import { Suspense } from 'react';
import ProjectFromQuery from './ProjectFromQuery';

export const metadata = { title: 'Start a project | Qutlas' };

export default function ProjectPage() {
  return <Suspense fallback={null}><ProjectFromQuery /></Suspense>;
}
