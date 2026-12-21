import Link from 'next/link';
import type { NavBrand, NavDepartment } from './SiteHeader';

const businessEmail = process.env.NEXT_PUBLIC_BUSINESS_EMAIL || 'hello@qutlas.com';

export default function SiteFooter({ departments, brands }: { departments: NavDepartment[]; brands: NavBrand[] }) {
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <div className="footer-about">
          <Link className="footer-brand" href="/" aria-label="Qutlas home"><img src="/icon_logo.png" alt="Qutlas" /></Link>
          <p>All you need to cut last.</p>
          <a className="footer-email" href={`mailto:${businessEmail}`}>{businessEmail}</a>
        </div>
        <nav className="footer-column" aria-label="Shop">
          <h2>Shop</h2>
          {departments.map((department) => <Link key={department.href} href={department.href}>{department.title}</Link>)}
          {brands.map((brand) => <Link key={brand.href} href={brand.href}>{brand.title}</Link>)}
        </nav>
        <nav className="footer-column" aria-label="Steel, wood and granite">
          <h2>Steel, wood and granite</h2>
          <Link href="/materials/steel">Steel cut to size</Link>
          <Link href="/materials/wood">Wood</Link>
          <Link href="/materials/granite">Granite</Link>
          <Link href="/project">Send a requirement</Link>
        </nav>
        <nav className="footer-column" aria-label="Help">
          <h2>Help</h2>
          <Link href="/business">Trade accounts</Link>
          <Link href="/delivery-and-returns">Delivery and returns</Link>
          <Link href="/faqs">Questions</Link>
          <Link href="/about">About</Link>
          <Link href="/qutters-lab">Qutters Lab</Link>
          <Link href="/terms">Terms of sale</Link>
          <Link href="/privacy">Privacy</Link>
          <a href={`mailto:${businessEmail}`}>Contact us</a>
        </nav>
      </div>
      <p className="footer-legal">© {new Date().getFullYear()} Ladja Steel Limited. Prices in naira and include 7.5% VAT.</p>
    </footer>
  );
}
