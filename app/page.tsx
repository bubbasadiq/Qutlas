import Link from 'next/link';
import HomeRequirement from './HomeRequirement';
import PlateDemo from './PlateDemo';
import SteelProfiles from './SteelProfiles';
import { getHomeData } from './lib/home';
import { ProductGrid } from './shop/ProductGrid';

export const dynamic = 'force-static';

const steps = [
  { title: 'Send it', text: 'In words, a drawing, a sketch or a photo.' },
  { title: 'We price it', text: 'Steel on the spot. Everything else within one working day.' },
  { title: 'We make it', text: 'Cut, bent, welded and finished, to fit your specifications.' },
  { title: 'You build', text: 'It arrives ready to use, with nothing left to cut.' },
];

const Ask = ({ brief, children }: { brief: string; children: React.ReactNode }) => <Link href={`/project?brief=${encodeURIComponent(brief)}`}>{children}</Link>;

export default async function Home() {
  const data = await getHomeData();
  const products = data?.wall.slice(0, 8) ?? [];

  return (
    <main className="home">
      <section className="hero" aria-labelledby="home-title">
        <div className="hero-ask">
          <h1 id="home-title"><span>Tell us what you need. </span><span>We will make it.</span></h1>
          <HomeRequirement />
        </div>
        <PlateDemo />
      </section>

      <section className="makes" aria-label="Things to ask for">
        <p>
          Ask us for a <Ask brief="A steel gate, 3m wide and 2m high, with a sliding track and a lock.">sliding gate</Ask>, a <Ask brief="A 3mm steel base plate, 300 x 200mm, with mounting holes for four motors.">robot chassis</Ask>, a <Ask brief="A steel frame for a hotel bar counter, 4m long, powder coated black.">hotel bar</Ask>, a <Ask brief="A steel trolley for a clinic, two shelves, with wheels.">clinic trolley</Ask>, a <Ask brief="Galvanised steel feed troughs for goats, 2m long, set of 10.">feed trough</Ask> or a <Ask brief="A granite kitchen countertop, 2.4m long and 600mm deep, with a cut-out for a sink.">granite worktop</Ask>. If you can describe it, we can price it.
        </p>
      </section>

      <section className="steel-band" aria-labelledby="steel-title">
        <h2 id="steel-title">Steel in your sizes, priced as you type</h2>
        <SteelProfiles />
        <p className="steel-band-more">We also cut <Link href="/materials/wood">wood</Link> and <Link href="/materials/granite">granite</Link>. Buying for a site or a factory? <Link href="/business">Get a trade quote</Link>.</p>
      </section>

      <section className="bar-steps" aria-labelledby="how-title">
        <h2 id="how-title">From your words to finished parts</h2>
        <ol>
          {steps.map((step) => <li key={step.title}><h3>{step.title}</h3><p>{step.text}</p></li>)}
        </ol>
      </section>

      {products.length > 0 && (
        <section className="home-shop" aria-labelledby="catalogue-title">
          <div className="home-shop-head">
            <h2 id="catalogue-title">Tools to finish the job</h2>
            <Link href="/shop">See all {data?.total} products</Link>
          </div>
          <ProductGrid products={products} />
        </section>
      )}

      <section className="ahead" aria-labelledby="ahead-title">
        <div>
          <h2 id="ahead-title">Next, materials that behave the way you ask</h2>
          <p>Cut steel is where we start. We are working towards materials designed from the behaviour you need, firm in one place and flexible in another, so more people can build things that are hard to build today.</p>
          <Link href="/about">Read where we are going</Link>
        </div>
        <img src="/images/lattice.webp" width="705" height="660" alt="A lattice whose bars grow thicker towards the centre, where it needs to be strongest" loading="lazy" />
      </section>
    </main>
  );
}
