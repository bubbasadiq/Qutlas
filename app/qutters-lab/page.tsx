import Link from 'next/link';
import Page from '../PageFrame';
import LabInterestForms from './LabInterestForms';

export const metadata = {
  title: 'Qutters Lab | Qutlas',
  description: 'Lab spaces for hubs and institutions, where people learn by building.',
};

// The same steps as an order on Qutlas, so what people learn here is how the real thing is made.
const steps = [['Draw', 'By hand, in words, or over a photo.'], ['Share', 'Send the link to your team or tutor.'], ['Settle', 'Answer every comment on the drawing.'], ['Approve', 'Sign off the exact design.'], ['Cut', 'Order it, or take the files to your own machine.']];

export default function QuttersLabPage() {
  return (
    <Page
      title="Learn to tell materials what to do."
      name="Qutters Lab"
    >
      <section className="lab-draw">
        <div><h2>Draw it. Talk it over. Cut it.</h2><p>Draw together and comment on each other&apos;s work. It keeps working when the internet does not.</p><Link className="primary-button" href="/draw/">Start drawing</Link></div>
        <ol>{steps.map(([name, does]) => <li key={name}><strong>{name}</strong><span>{does}</span></li>)}</ol>
      </section>
      <LabInterestForms />
    </Page>
  );
}
