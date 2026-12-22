import Link from 'next/link';
import SteelPricer from './SteelPricer';

export const metadata = {
  title: 'Steel cut to size, priced instantly | Qutlas',
  description: 'Sheet, plate, angle, flat bar, tube and pipe cut to your sizes in Abuja. Enter your parts and get a price and delivery date in seconds.',
};

export default function SteelPage() {
  return (
    <main className="steel-page">
      <nav className="shop-breadcrumbs" aria-label="Breadcrumb"><ol><li><Link href="/">Home</Link></li><li><Link href="/materials">Materials</Link></li><li><span aria-current="page">Steel</span></li></ol></nav>
      <h1>Steel, priced as you type</h1>
      <SteelPricer />
      <p className="steel-foot">Mild steel, cut in Abuja. Lengths come from 6m stock and sheet from quarter sheets, and the offcuts are yours.</p>
    </main>
  );
}
