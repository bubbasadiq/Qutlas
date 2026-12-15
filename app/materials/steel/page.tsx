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
      <h1>Steel cut to size, priced in seconds</h1>
      <p className="steel-intro">Enter your parts. You get the full price and a delivery date straight away, and we start buying your steel as soon as you pay. Mild steel, cut to size in Abuja.</p>
      <SteelPricer />
      <section className="steel-how" aria-labelledby="steel-how-title">
        <h2 id="steel-how-title">What your price covers</h2>
        <ul>
          <li>Your price covers the steel, cutting, delivery and VAT. Nothing is added later.</li>
          <li>Lengths are cut from 6m stock and sheet from quarter sheets. The offcuts are yours and come with your order.</li>
          <li>If we cannot buy your steel at the price you paid, we refund you in full.</li>
          <li>Need a shape that is not a rectangle or a disc? <Link href="/project?material=steel">Send us the drawing</Link> and we will price it within one working day.</li>
        </ul>
      </section>
    </main>
  );
}
