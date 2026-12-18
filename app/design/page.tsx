import Link from 'next/link';
import { Suspense } from 'react';
import DesignFromQuery from './DesignFromQuery';

export const metadata = {
  title: 'Design and price it | Qutlas',
  description: 'Describe what you want made in steel. Qutlas draws it with steel we stock, prices every part and delivers in Abuja.',
};

export default function DesignPage() {
  return (
    <main className="page design-page">
      <nav className="shop-breadcrumbs" aria-label="Breadcrumb"><ol><li><Link href="/">Home</Link></li><li><span aria-current="page">Design and price it</span></li></ol></nav>
      <h1>Design and price it</h1>
      <p className="page-intro">Describe it, or add a photo. We draw it with steel we stock and price every part. Ask for changes until it is right.</p>
      <Suspense fallback={null}><DesignFromQuery /></Suspense>
    </main>
  );
}
