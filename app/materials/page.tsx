import Link from 'next/link';
import Page from '../PageFrame';
import SteelProfiles from '../SteelProfiles';
import { materials } from '../site-data';

export const metadata = {
  title: 'Steel, wood and granite | Qutlas',
  description: 'Steel, wood and granite cut to your sizes and delivered ready to use.',
};

export default function MaterialsPage() {
  return (
    <Page title="Steel, wood and granite" intro="Cut to your sizes and delivered ready to use.">
      <div className="page-cards">
        {materials.map((material) => (
          <article key={material.id} className="page-card">
            <div>
              <h2>{material.name}</h2>
              <p>{material.description}</p>
              <Link className={material.id === 'steel' ? 'primary-button' : 'secondary-button'} href={material.href}>{material.id === 'steel' ? 'Price my steel' : `See ${material.name.toLowerCase()}`}</Link>
            </div>
          </article>
        ))}
      </div>
      <section className="steel-band" aria-labelledby="profiles-title">
        <h2 id="profiles-title">The steel we cut</h2>
        <SteelProfiles />
      </section>
    </Page>
  );
}
