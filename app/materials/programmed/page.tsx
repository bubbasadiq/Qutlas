import HardChart from '../../draw/HardChart';
import { missed, score, share, sources, steels } from '../../lib/draw/program';
import Page from '../../PageFrame';

export const metadata = { title: 'Programmed steel | Qutlas', description: 'Say what a steel part must do. See the steel, the heat and the hardness we predict, beside published tests.' };

const all = score();
const facts: [string, string][] = [[String(all.n), 'published tests compared'], [`${Math.round(all.off * 100)}%`, 'out on average'], [`${all.inside} of ${all.n}`, `inside the ${Math.round(share * 100)}% we allow either side`]];
export default function ProgrammedPage() {
  return (
    <Page title="Same steel. Different orders." name="Programmed steel" parent={{ label: 'Materials', href: '/materials' }} action={{ label: 'Program a part', href: '/draw?brief=mill%20beater%20that%20resists%20wear' }}>
      <dl className="hard-facts">{facts.map(([n, words]) => <div key={words}><dt>{words}</dt><dd>{n}</dd></div>)}</dl>
      <section className="hard-list" aria-labelledby="hard-title">
        <h2 id="hard-title">Every prediction, beside its test</h2>
        <p className="hard-key"><span className="is-said">We predict</span><span className="is-got">Published tests</span></p>
        <ul>{steels.map((steel) => <li key={steel.id}><h3>{steel.id}{steel.name !== steel.id && `, sold as ${steel.name}`}</h3><HardChart steel={steel} small /></li>)}</ul>
      </section>
      <section className="hard-miss">
        <div><h2>The one we got wrong</h2><p>1137 was cooled in oil at 25mm and never hardened through. So Draw it now asks how thick a part is before it answers.</p></div>
        <HardChart steel={missed} small />
      </section>
      <p className="hard-from">Hardness in Brinell. Sum from <a href={sources.sum.href}>{sources.sum.name}</a>. Tests from <a href={sources.measured.href}>{sources.measured.name}</a>, taken as an hour at each heat.</p>
    </Page>
  );
}
