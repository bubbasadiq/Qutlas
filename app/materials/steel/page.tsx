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
        <h2 id="steel-how-title">How your price is worked out</h2>
        <ul>
          <li>We buy your steel from the market for your order. Lengths are charged as whole 6m lengths and sheet in quarter sheets of 1220 x 610mm, and the offcuts are delivered with your parts.</li>
          <li>Cutting, sawing and bending are done on machines we rent from partner workshops. Each machine your order needs adds one booking and the transport to get your steel there.</li>
          <li>Machine work is charged by the metre of cut, by the saw cut, by the bend and by the hole. VAT and the payment fee are included in the total.</li>
          <li>Your date allows a day to buy the steel, a day for each machine and a day in reserve. If we cannot buy your steel at the price shown, we refund you in full.</li>
          <li>Need a shape that is not a rectangle or a disc? <Link href="/project?material=steel">Send us the drawing</Link> and we will price it within one working day.</li>
        </ul>
      </section>
    </main>
  );
}
