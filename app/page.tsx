import Link from 'next/link';
import HomeRequirement from './HomeRequirement';
import MaterialDoors from './MaterialDoors';
import PlateDemo from './PlateDemo';
import { getHomeData } from './lib/home';
import { ProductGrid } from './shop/ProductGrid';

// Built once per deploy from Shopify data; the scheduled rebuild refreshes it.
export const dynamic = 'force-static';

export default async function Home() {
  const data = await getHomeData();
  const products = data?.wall.slice(0, 4) ?? [];

  return (
    <main>
      <section className="hero" aria-labelledby="home-title">
        <h1 id="home-title"><span>Tell the material </span><span>what to do.</span></h1>
        <HomeRequirement />
        <MaterialDoors />
      </section>

      <section className="live" aria-labelledby="live-title">
        <h2 id="live-title">Pull the corner. The steel follows.</h2>
        <PlateDemo />
      </section>

      {products.length > 0 && (
        <section className="home-shop" aria-labelledby="shop-title">
          <div className="home-shop-head"><h2 id="shop-title">Tools for the part you play</h2><Link className="secondary-button" href="/shop">Open the shop</Link></div>
          <ProductGrid products={products} />
        </section>
      )}

      <section className="ahead" aria-labelledby="ahead-title">
        <div>
          <h2 id="ahead-title">Today we shape it. Next, we program it.</h2>
          <Link className="secondary-button" href="/about">Where we are going</Link>
        </div>
        <img src="/images/lattice.webp" width="705" height="660" alt="A lattice whose bars grow thicker towards the centre, where it needs to be strongest" loading="lazy" />
      </section>
    </main>
  );
}
