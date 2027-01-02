import Page from '../PageFrame';
import MountForm from './MountForm';
import MountView from './MountView';

export const metadata = { title: 'Quick-release mount | Qutlas', description: 'A two-part aluminium mount that lets you change what a drone carries by hand, on the ground.' };

export default function MountPage() {
  return (
    <Page title="Swap what it carries, by hand." name="Quick-release mount" action={{ label: 'Ask for a pair', href: '#price' }} secondary={{ label: 'Draw your own', href: '/draw' }}>
      <MountView />
      <div className="mount-facts">
        <section><h2>Metal carries the load.</h2><p>Six solid lugs hold the payload. The springs only bring the slide back.</p></section>
        <section><h2>It goes in one way.</h2><p>An offset key is there to stop a turned payload before the contacts meet.</p></section>
        <section><h2>Made to fit Quiver.</h2><p>It uses the same holes and screws as Arrow’s open-source drone. The pair is designed at 58 g.</p></section>
      </div>
      <p className="mount-check">The first pairs go out after our load tests. Have your aircraft checked before you fly one.</p>
      <section className="mount-ask" id="price"><h2>Ask for a pair</h2><MountForm /></section>
    </Page>
  );
}
