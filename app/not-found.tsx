import Page from './PageFrame';

export default function NotFound() {
  return <Page title="This page did not do what it was told." name="Page not found" action={{ label: 'Go to the homepage', href: '/' }} secondary={{ label: 'Browse the shop', href: '/shop' }} />;
}
