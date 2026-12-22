import type { Metadata, Viewport } from 'next';
import SiteFooter from './SiteFooter';
import SiteHeader, { type NavBrand, type NavDepartment } from './SiteHeader';
import '@fontsource-variable/mona-sans/wdth.css';
import './storefront.css';
import { getMenu, shopConfigured, shopHref } from './lib/shopify';
import { departmentsFrom } from './shop/components';
import { ShopifyCartProvider } from './shop/ShopifyCart';
import './shop/shop.css';
import './home.css';
import './materials/steel/steel.css';
import './design/design.css';
import './pages.css';
import './system.css';

export const metadata: Metadata = {
  title: 'Qutlas | Tell us what you need. We make it.',
  description: 'Steel, wood and granite made to your sizes, steel priced in seconds, and tools and equipment delivered across Nigeria.',
  openGraph: {
    title: 'Qutlas | Tell us what you need. We make it.',
    description: 'Steel, wood and granite made to your sizes, and tools and equipment delivered across Nigeria.',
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
