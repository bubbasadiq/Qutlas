import { notFound } from 'next/navigation';
import Page from '../../PageFrame';
import { materials } from '../../site-data';

type MaterialPageProps = { params: Promise<{ material: string }> };

export function generateStaticParams() {
  return materials.filter(({ id }) => id !== 'steel').map(({ id }) => ({ material: id }));
}

export async function generateMetadata({ params }: MaterialPageProps) {
  const { material: id } = await params;
  const material = materials.find((item) => item.id === id);
  return material ? { title: `${material.name} cut to size | Qutlas`, description: material.description } : { title: 'Not found | Qutlas' };
}

export default async function MaterialPage({ params }: MaterialPageProps) {
  const { material: id } = await params;
  const material = materials.find((item) => item.id === id);
  if (!material || material.id === 'steel') notFound();

  return (
    <Page
      title={material.name}
      intro={material.description}
      parent={{ label: 'Steel, wood and granite', href: '/materials' }}
      action={{ label: 'Send a requirement', href: `/project?material=${material.id}` }}
      sections={[
        { title: 'What we supply', body: <ul>{material.forms.map((form) => <li key={form}>{form}</li>)}</ul> },
        { title: 'What to send us', body: <ul><li>Sizes in mm and how many you need</li><li>Where it is going</li><li>A drawing or photo, if you have one</li></ul> },
        { title: 'Price and date', body: <p>We reply with a price and delivery date within one working day.</p> },
      ]}
    />
  );
}
