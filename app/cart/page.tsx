import CartView from './CartView';

export const metadata = { title: 'Your cart | Qutlas', robots: { index: false } };

export default function CartPage() {
  return <main className="shop-page"><CartView /></main>;
}
