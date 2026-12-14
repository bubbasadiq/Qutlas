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
      <p className="steel-intro">Enter your parts. You get the price and delivery date straight away, and your order goes to the cutting queue as soon as you pay. Mild steel, cut in our Abuja workshop.</p>
      <SteelPricer />
      <section className="steel-how" aria-labelledby="steel-how-title">
        <h2 id="steel-how-title">How your price is worked out</h2>
        <ul>
          <li>Steel is charged by weight, for the parts you order plus the spacing between them on the sheet.</li>
          <li>Lengths are cut from 6m stock. Offcuts under 600mm are scrap and are included in your price; longer ones we keep.</li>
          <li>Cutting, holes, bends and primer are charged by the job, with VAT and the payment fee included in the total.</li>
          <li>Need a shape that is not a rectangle or a disc, or a drawing cut on the plasma or laser cutter? <Link href="/project?material=steel">Send us the drawing</Link> and we will price it within one working day.</li>
        </ul>
      </section>
    </main>
  );
}
