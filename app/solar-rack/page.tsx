import Page from '../PageFrame';
import RackForm from './RackForm';

export const metadata = { title: 'Solar roof rack | Qutlas', description: 'A steel rack for solar panels that holds on from under the eaves, so nothing is drilled through the roofing sheet.' };

export default function SolarRackPage() {
  return (
    <Page title="Solar on the roof. No holes in it." name="Solar roof rack" action={{ label: 'Send your roof', href: '#roof' }}>
      <img className="rack-roof" src="/images/solar-rack.webp" width="2000" height="1180" alt="Four solar panels on two steel rails, over the ribbed metal roof of a house" />
      <figure className="rack-eave">
        <img src="/images/solar-rack-eave.webp" width="1600" height="1000" alt="Steel plates at the end of a rail going round the edge of the roof and under the eave" loading="lazy" />
        <figcaption><h2>It holds the house, not the sheet.</h2><p>Steel plates reach round the eaves and bolt to the rafters. The rails rest on rubber, and the roofing sheet is never drilled.</p><p>Made for plain roofs with two slopes. We check your roof and walls before we make one.</p></figcaption>
      </figure>
      <section className="rack-ask" id="roof"><h2>Tell us about your roof</h2><RackForm /></section>
    </Page>
  );
}
