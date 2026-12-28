import Link from 'next/link';
import Page from '../../PageFrame';
import { boardsOf, clears, isMetal, isTimber, stones, stuff } from '../../lib/draw/stuff';
import { passportIds, passportLink } from '../../lib/draw/passport';
import Slab from '../Slab';

export const metadata = { title: 'Material passports | Qutlas', description: 'What each material weighs, how stiff and strong it is, and who says so.' };

const groups = [
  { name: 'Metal', list: passportIds.filter(isMetal) },
  { name: 'Timber', list: passportIds.filter(isTimber) },
  { name: 'Board', list: boardsOf },
  { name: 'Stone', list: stones },
  { name: 'Clear and printed', list: [...clears, 'printed' as const] },
];

export default function PassportsPage() {
  return (
    <Page title="Know the material." name="Material passports" parent={{ label: 'Materials', href: '/materials' }}>
      {groups.map(({ name, list }) => (
        <section key={name} className="passport-group">
          <h2>{name}</h2>
          <ul className="passport-list">{list.map((id) => <li key={id}><Link href={passportLink(id)}><Slab id={id} /><strong>{stuff[id].name}</strong></Link></li>)}</ul>
        </section>
      ))}
    </Page>
  );
}
