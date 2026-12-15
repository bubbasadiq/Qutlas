import Page from '../PageFrame';

export const metadata = {
  title: 'About Qutlas',
  description: 'Qutlas makes what you need to build, and sells the tools to build it with.',
};

export default function AboutPage() {
  return (
    <Page
      title="About Qutlas"
      intro="We make what you need to build, and sell the tools to build it with."
      action={{ label: 'Send a requirement', href: '/project' }}
      secondary={{ label: 'Browse the shop', href: '/shop' }}
      sections={[
        { title: 'What we do', body: <p>We cut, bend, weld and finish steel, wood and granite to your sizes, and deliver it ready to use. Our shop carries tools, hardware, lighting and equipment.</p> },
        { title: 'Who it is for', body: <p>Builders, engineers, designers, farms, clinics, hotels and anyone making or fixing something. One part or a whole project.</p> },
        { title: 'The name', body: <p>Qutlas: all you need to cut last. When your parts arrive, there is nothing left for you to cut.</p> },
        { title: 'Who we are', body: <p>Qutlas is run by Ladja Steel Limited, a Nigerian steel company.</p> },
      ]}
    />
  );
}
