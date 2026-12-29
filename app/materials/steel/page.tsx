import Link from 'next/link';
import SteelList from './SteelList';

export const metadata = {
  title: 'Steel cut to size | Qutlas',
  description: 'Sheet, plate, angle, flat bar, tube and pipe cut to your sizes. List your parts and send them for a price.',
};

export default function SteelPage() {
  return (
    <main className="steel-page">
      <nav className="shop-breadcrumbs" aria-label="Breadcrumb"><ol><li><Link href="/">Home</Link></li><li><Link href="/materials">Materials</Link></li><li><span aria-current="page">Steel</span></li></ol></nav>
      <h1>Tell steel its size.</h1>
      <SteelList />
      <p className="steel-foot">Mild steel. Lengths come from 6m stock and sheet from quarter sheets, and the offcuts are yours.</p>
    </main>
  );
}
