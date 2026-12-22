import Page from '../PageFrame';

export const metadata = {
  title: 'About Qutlas',
  description: 'Qutlas makes what you need to build, and sells the tools to build it with.',
};

export default function AboutPage() {
  return (
    <Page
      title="About Qutlas"
      sections={[
        { title: 'Today', body: <p>We cut, bend, weld and finish steel, wood and granite to your sizes, and sell the tools to build with them.</p> },
        { title: 'Next', body: <p>Programmable materials. You say how a part should behave, and its shape, make-up and method are worked out to match. It is early work, and cut steel is the first step.</p> },
        { title: 'The name', body: <p>All you need to cut last. When your parts arrive, there is nothing left for you to cut.</p> },
        { title: 'The company', body: <p>Qutlas is run by Ladja Steel Limited, a Nigerian steel company.</p> },
      ]}
    >
      <img className="about-lattice" src="/images/lattice.webp" width="705" height="660" alt="A lattice whose bars grow thicker towards the centre, where it needs to be strongest" />
    </Page>
  );
}
