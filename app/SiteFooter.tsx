import Link from 'next/link';
import type { NavBrand } from './SiteHeader';

const businessEmail = process.env.NEXT_PUBLIC_BUSINESS_EMAIL || 'hello@qutlas.com';

export default function SiteFooter({ brands }: { brands: NavBrand[] }) {
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <div className="footer-about">
          <Link className="footer-brand" href="/" aria-label="Qutlas home"><img src="/icon_logo.png" alt="Qutlas" /></Link>
          <p>All you need to cut last.</p>
          <a className="footer-email" href={`mailto:${businessEmail}`}>{businessEmail}</a>
        </div>
        <nav className="footer-column" aria-label="Make">
          <h2>Make</h2>
          <Link href="/draw">Draw it</Link>
          <Link href="/materials/steel">Steel to size</Link>
          <Link href="/materials/steel/made">Steel from a drawing</Link>
          <Link href="/materials/wood">Wood</Link>
          <Link href="/materials/granite">Granite</Link>
          <Link href="/materials/passports">Material passports</Link>
          <Link href="/materials/programmed">Programmed steel</Link>
          <Link href="/quick-release-mount">Quick-release mount</Link>
          <Link href="/project">Not sure yet</Link>
        </nav>
        <nav className="footer-column" aria-label="Buy">
          <h2>Buy</h2>
          <Link href="/shop">Shop</Link>
          {brands.map((brand) => <Link key={brand.href} href={brand.href}>{brand.title}</Link>)}
          <Link href="/shop/request">Ask for a product</Link>
          <Link href="/business">Trade quotes</Link>
        </nav>
        <nav className="footer-column" aria-label="Help">
          <h2>Help</h2>
          <Link href="/delivery-and-returns">Delivery and returns</Link>
          <Link href="/part">Follow your parts</Link>
          <Link href="/faqs">Questions</Link>
          <Link href="/about">About</Link>
          <Link href="/qutters-lab">Qutters Lab</Link>
          <Link href="/terms">Terms of sale</Link>
          <Link href="/privacy">Privacy</Link>
          <a href={`mailto:${businessEmail}`}>Contact us</a>
        </nav>
      </div>
      <p className="footer-legal">© {new Date().getFullYear()} Ladja Steel Limited. Shop prices are in naira and include 7.5% VAT.</p>
    </footer>
  );
}
