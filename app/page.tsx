import Link from 'next/link';
import { getHomeData } from './lib/home';
import { ProductGrid } from './shop/ProductGrid';
import ProductImage from './shop/ProductImage';
import { SearchForm } from './shop/SearchForm';
import { materials } from './site-data';

export const dynamic = 'force-static';

const quickLinks = [
  { label: 'Cordless tools', href: '/shop/cordless-power-tools' },
  { label: 'Hand tools', href: '/shop/hand-tools' },
  { label: 'Lighting', href: '/shop/lighting-and-electrical' },
  { label: 'Safety and workwear', href: '/shop/safety-and-workwear' },
  { label: 'Steel cut to size', href: '/materials/steel' },
];

const promises = [
  { title: 'Prices include VAT', text: 'The price you see is the price you pay for the item, with 7.5% VAT inside.' },
  { title: 'Delivery across Nigeria', text: 'From ₦5,000 per order, shown at checkout before you pay.' },
  { title: 'Pay your way', text: 'Card, bank transfer or USSD, secured by Paystack.' },
  { title: 'Trade and bulk orders', text: 'Send your list for one quote on stock, pricing and delivery.' },
];

const quoteSteps = [
  { title: 'Choose the material and form', text: 'Sheet, plate, tube, timber board or granite slab.' },
  { title: 'Add sizes and quantities', text: 'Type them in, or attach a drawing or photo.' },
  { title: 'Get a confirmed quote', text: 'We reply within one working day with price, cutting and delivery.' },
];

export default async function Home() {
  const data = await getHomeData();

  return (
    <main className="home">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <h1 id="home-title">Tools, lighting and steel, delivered across Nigeria.</h1>
          <SearchForm id="home-search" className="home-search" buttonLabel="Search" />
          <nav className="home-quick" aria-label="Popular departments">
            {quickLinks.map((link) => <Link key={link.href} href={link.href}>{link.label}</Link>)}
          </nav>
        </div>
        {data && data.wall.length > 0 && (
          <div className="home-wall" aria-hidden="true">
            {data.wall.map((product, index) => (
              <Link key={product.id} href={`/shop/products/${product.handle}`} className={`home-wall-tile tile-${index}`} tabIndex={-1}>
                <ProductImage image={product.featuredImage} title={product.title} sizes="180px" priority={index < 6} />
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="home-promises" aria-label="Why buy from Qutlas">
        {promises.map((item) => <div key={item.title}><h2>{item.title}</h2><p>{item.text}</p></div>)}
      </section>

      {data && data.departments.length > 0 && (
        <section className="home-section" aria-labelledby="departments-title">
          <div className="home-section-head">
            <h2 id="departments-title">Shop by department</h2>
            <Link className="home-more" href="/shop">All {data.total} products</Link>
          </div>
          <div className="home-departments">
            {data.departments.map((department) => (
              <Link key={department.href} href={department.href} className="home-department">
                <div className="home-department-image"><ProductImage image={department.image} title={department.title} sizes="200px" /></div>
                <h3>{department.title}</h3>
                <p>{department.count} products</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {data?.rows.map((row) => (
        <section className="home-section" key={row.handle} aria-labelledby={`row-${row.handle}`}>
          <div className="home-section-head">
            <h2 id={`row-${row.handle}`}>{row.title}</h2>
            <Link className="home-more" href={`/shop/${row.handle}`}>See all</Link>
          </div>
          <ProductGrid products={row.products} />
        </section>
      ))}

      {data && data.brands.length > 0 && (
        <section className="home-section" aria-labelledby="brands-title">
          <div className="home-section-head"><h2 id="brands-title">Shop by brand</h2></div>
          <div className="home-brands">
            {data.brands.map((brand) => (
              <Link key={brand.href} href={brand.href} className="home-brand">
                <div className="home-brand-images">{brand.images.map((image) => <div key={image.url}><ProductImage image={image} title={brand.title} sizes="120px" /></div>)}</div>
                <h3>{brand.title}</h3>
                <p>{brand.count} products</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="home-materials" aria-labelledby="materials-title">
        <div className="home-materials-copy">
          <h2 id="materials-title">Steel, wood and granite, cut to your size.</h2>
          <ol className="home-steps">
            {quoteSteps.map((step, index) => <li key={step.title}><span>{index + 1}</span><div><h3>{step.title}</h3><p>{step.text}</p></div></li>)}
          </ol>
          <Link className="primary-button home-materials-cta" href="/project">Get a quote</Link>
        </div>
        <div className="home-materials-cards">
          {materials.map((material) => (
            <Link key={material.id} href={`/materials/${material.id}`} className="home-material">
              <img src={material.image} alt={material.alt} loading="lazy" />
              <span>{material.name}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-trade" aria-labelledby="trade-title">
        <h2 id="trade-title">Buying for a site, a workshop or a company?</h2>
        <ul>
          <li>One quote for your whole list</li>
          <li>Pricing for bulk and repeat orders</li>
          <li>Delivery to site, anywhere in Nigeria</li>
        </ul>
        <Link className="primary-button" href="/business">Request a trade quote</Link>
      </section>
    </main>
  );
}
