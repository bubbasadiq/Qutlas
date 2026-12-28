import { Suspense } from 'react';
import Page from '../PageFrame';
import DrawStudio, { AskFirst } from './DrawStudio';
import './workspace.css';

export const metadata = { title: 'Say it, see it drawn | Qutlas', description: 'Describe a table, gate, bracket or cabinet. Get a 3D model, a drawing, a cut list and a cutting file, then order it.', manifest: '/draw.webmanifest', appleWebApp: { title: 'Qutlas' }, icons: { apple: '/icon-192.png' } };

export default function DrawPage() {
  return <Page title="Say it. Watch it take shape." name="Draw it"><Suspense fallback={<AskFirst />}><DrawStudio /></Suspense></Page>;
}
