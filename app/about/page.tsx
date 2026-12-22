import Page from '../PageFrame';

export const metadata = {
  title: 'About Qutlas',
  description: 'Qutlas makes what you need to build, and sells the tools to build it with.',
};

export default function AboutPage() {
  return (
    <Page
      title="Materials should do what you ask."
      name="About"
      sections={[
        { title: 'Today', body: <p>You give us a size, and steel takes it.</p> },
        { title: 'Next', body: <p>You say how a part should behave: firm here, flexible there. The material is made to do it.</p> },
        { title: 'The name', body: <p>All you need to cut last. When your parts arrive, there is nothing left for you to cut.</p> },
        { title: 'The company', body: <p>Qutlas is run by Ladja Steel Limited, a Nigerian steel company.</p> },
      ]}
    >
      <img className="about-lattice" src="/images/lattice.webp" width="705" height="660" alt="A lattice whose bars grow thicker towards the centre, where it needs to be strongest" />
    </Page>
  );
}
