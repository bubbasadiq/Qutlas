import type { Metadata, Viewport } from 'next';
import SiteFooter from './SiteFooter';
import SiteHeader, { type NavBrand, type NavDepartment } from './SiteHeader';
import './storefront.css';
import { getMenu, shopConfigured, shopHref } from './lib/shopify';
import { departmentsFrom } from './shop/components';
import { ShopifyCartProvider } from './shop/ShopifyCart';
import './shop/shop.css';
import './home.css';
import './materials/steel/steel.css';

export const metadata: Metadata = {
  title: 'Qutlas | Tools, lighting and steel, delivered across Nigeria',
  description: 'Shop power tools, hand tools, lighting and safety gear with prices that include VAT, or get steel, wood and granite cut to size. Delivery across Nigeria.',
  openGraph: {
    title: 'Qutlas | Tools, lighting and steel, delivered across Nigeria',
    description: 'Power tools, hand tools, lighting and safety gear, plus steel, wood and granite cut to size.',
    type: 'website',
  },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

// The menu comes from Shopify's main menu, so new departments and brands appear without a code change.
async function navigation(): Promise<{ departments: NavDepartment[]; brands: NavBrand[] }> {
  if (!shopConfigured) return { departments: [], brands: [] };
  const menu = await getMenu().catch(() => []);
  const brandsItem = menu.find((item) => item.title.toLowerCase() === 'brands');
  return {
    departments: departmentsFrom(menu),
    brands: (brandsItem?.items ?? []).map((brand) => ({ title: brand.title, href: shopHref(brand.url) })),
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nav = await navigation();
  return (
    <html lang="en">
      <body>
        <ShopifyCartProvider>
          <SiteHeader departments={nav.departments} brands={nav.brands} />
          {children}
        </ShopifyCartProvider>
        <SiteFooter departments={nav.departments} brands={nav.brands} />
      </body>
    </html>
  );
}
