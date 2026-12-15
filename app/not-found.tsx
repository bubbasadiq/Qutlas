import Page from './PageFrame';

export default function NotFound() {
  return <Page title="Page not found" intro="That page has moved or does not exist." action={{ label: 'Go to the homepage', href: '/' }} secondary={{ label: 'Browse the shop', href: '/shop' }} />;
}
