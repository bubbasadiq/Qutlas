import { notFound } from 'next/navigation';
import Page from '../../../PageFrame';
import { isStuff, stuff } from '../../../lib/draw/stuff';
import { cutBy, rulesOf } from '../../../lib/draw/shop';
import { figuresOf, numberOf, passportIds } from '../../../lib/draw/passport';
import Slab from '../../Slab';
import Shaping from './Shaping';

export const dynamicParams = false;
export const generateStaticParams = () => passportIds.map((id) => ({ id }));

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  return isStuff(id) ? { title: `${stuff[id].name} | Qutlas`, description: stuff[id].use } : {};
}

export default async function PassportPage({ params }: Props) {
  const { id } = await params;
  if (!isStuff(id)) notFound();
  const facts = stuff[id];
  const { sheet, grade } = rulesOf(id);
  return (
    <Page title={facts.name} parent={{ label: 'Material passports', href: '/materials/passports' }}>
      <div className="passport">
        <div className="passport-side">
          <Slab id={id} />
          <p>{facts.use}</p>
          <dl>
            <div><dt>Number</dt><dd>{numberOf(id)}</dd></div>
            <div><dt>Grade</dt><dd>{grade}</dd></div>
            <div><dt>Can</dt><dd>{facts.can.join(', ')}</dd></div>
            {facts.cannot.length > 0 && <div><dt>Cannot</dt><dd>{facts.cannot.join(', ')}</dd></div>}
            <div><dt>Made by</dt><dd>{cutBy(id)}</dd></div>
            <div><dt>{id === 'printed' ? 'Largest print' : 'Full sheet'}</dt><dd>{sheet[0]} x {sheet[1]}mm</dd></div>
          </dl>
        </div>
        <div className="passport-main">
          <table className="passport-figures">
            <thead><tr><td /><th scope="col">Published</th><th scope="col">We design to</th></tr></thead>
            <tbody>{figuresOf(id).map(({ name, unit, said, ours }) => (
              <tr key={name}>
                <th scope="row">{name}<span>{unit}</span></th>
                <td>{said ? <>{said.say}{said.note && <span>{said.note}</span>}<a href={said.from.href} target="_blank" rel="noreferrer">{said.from.name}</a></> : <span>No source yet</span>}</td>
                <td>{ours}</td>
              </tr>
            ))}</tbody>
          </table>
          <Shaping id={id} />
          <section><h2>Our own tests</h2><p>None yet.</p></section>
        </div>
      </div>
    </Page>
  );
}
