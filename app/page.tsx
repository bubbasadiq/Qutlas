import Link from 'next/link';
import HomeRequirement from './HomeRequirement';
import { getHomeData } from './lib/home';
import { ProductGrid } from './shop/ProductGrid';
import { materials } from './site-data';

export const dynamic = 'force-static';

const ways = [
  { title: 'Make something', text: 'Parts and products from your description, drawing or photo. Cut, bent, drilled, welded and finished.', action: 'Send a requirement', href: '/project' },
  { title: 'Steel cut to size', text: 'Sheet, plate, angle, flat bar, tube and pipe in your sizes. Priced in seconds, paid online, cut in Abuja.', action: 'Price my steel', href: '/materials/steel' },
  { title: 'Shop the catalogue', text: 'Tools, hardware, lighting and equipment, ready to buy on their own and delivered across Nigeria.', action: 'Browse the catalogue', href: '/shop' },
];

const steps = [
  { title: 'Send it', text: 'Describe it in words, or add a drawing, sketch or photo. No CAD needed.' },
  { title: 'We price it', text: 'Steel cut to size is priced on the spot. Anything else comes back within one working day.' },
  { title: 'We make it', text: 'Cut, bent, welded and finished, to fit your specifications.' },
  { title: 'You build', text: 'Delivered to you, ready to use. Nothing left for you to cut.' },
];

const fields = [
  { title: 'Construction', text: 'Gates, railings, staircases, brackets, roof trusses and site tools.' },
  { title: 'Robotics and engineering', text: 'Chassis plates, brackets, enclosures, test rigs and prototypes.' },
  { title: 'Hospitality', text: 'Bar frames, counters, shelving, signage and kitchen fittings.' },
  { title: 'Medicine', text: 'Trolleys, bed frames, equipment mounts and repairs for clinics.' },
  { title: 'Agriculture', text: 'Feed troughs, pens, frames, tank stands and processing tables.' },
  { title: 'Furniture and interiors', text: 'Table frames, granite tops, shelving, doors and fittings.' },
];

const forms: Record<string, string[]> = {
  steel: ['Sheet', 'Plate', 'Angle', 'Flat bar', 'Square tube', 'Round pipe'],
  wood: ['Boards', 'Plywood', 'Beams', 'Panels'],
  granite: ['Slabs', 'Countertops', 'Tiles', 'Steps'],
};

export default async function Home() {
  const data = await getHomeData();
  const products = data?.wall.slice(0, 8) ?? [];

  return (
    <main className="home">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-inner">
          <h1 id="home-title">Tell us what you need.<br />We will make it.</h1>
          <HomeRequirement />
          <p className="home-hero-alt">Not making anything? <Link href="/materials/steel">Price steel cut to size</Link> or <Link href="/shop">shop the catalogue</Link>.</p>
        </div>
      </section>

      <section className="home-ways" aria-label="Three ways to use Qutlas">
        {ways.map((way) => (
          <Link key={way.title} href={way.href} className="home-way">
            <h2>{way.title}</h2>
            <p>{way.text}</p>
            <span>{way.action}</span>
          </Link>
        ))}
      </section>

      <section className="home-block" aria-labelledby="how-title">
        <h2 id="how-title" className="home-h2">How it works</h2>
        <ol className="home-how">
          {steps.map((step, index) => <li key={step.title}><span>{String(index + 1).padStart(2, '0')}</span><h3>{step.title}</h3><p>{step.text}</p></li>)}
        </ol>
      </section>

      <section className="home-block" aria-labelledby="fields-title">
        <h2 id="fields-title" className="home-h2">Made for every field</h2>
        <div className="home-fields">
          {fields.map((field) => (
            <Link key={field.title} className="home-field" href={`/project?brief=${encodeURIComponent(`${field.title}: `)}`}>
              <h3>{field.title}</h3>
              <p>{field.text}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-block" aria-labelledby="materials-title">
        <h2 id="materials-title" className="home-h2">Steel, wood and granite, cut to size</h2>
        <div className="home-mats">
          {materials.map((material) => (
            <div key={material.id} className="home-mat">
              <img src={material.image} alt={material.alt} loading="lazy" />
              <div>
                <h3>{material.name}</h3>
                <ul>{(forms[material.id] ?? []).map((form) => <li key={form}>{form}</li>)}</ul>
                {material.id === 'steel'
                  ? <Link className="home-mat-action" href="/materials/steel">Price my steel now</Link>
                  : <Link className="home-mat-action is-quiet" href={`/project?material=${material.id}`}>Request {material.name.toLowerCase()}</Link>}
              </div>
            </div>
          ))}
        </div>
      </section>

      {products.length > 0 && (
        <section className="home-block" aria-labelledby="catalogue-title">
          <div className="home-block-head">
            <h2 id="catalogue-title" className="home-h2">The catalogue</h2>
            <Link className="home-more" href="/shop">All {data?.total} products</Link>
          </div>
          {data && data.departments.length > 0 && (
            <nav className="home-depts" aria-label="Departments">
              {data.departments.map((department) => <Link key={department.href} href={department.href}>{department.title}<span>{department.count}</span></Link>)}
            </nav>
          )}
          <ProductGrid products={products} />
        </section>
      )}

      <section className="home-trade" aria-labelledby="trade-title">
        <h2 id="trade-title">Buying for a site, a factory or a company?</h2>
        <ul>
          <li>One quote for your whole list</li>
          <li>Pricing for bulk and repeat orders</li>
          <li>Delivery to site</li>
        </ul>
        <Link className="primary-button" href="/business">Open a trade account</Link>
      </section>

      <section className="home-name" aria-label="The name">
        <p>Qutlas. All you need to cut last.</p>
      </section>
    </main>
  );
}
