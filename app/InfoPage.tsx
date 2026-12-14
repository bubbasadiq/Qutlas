import Link from 'next/link';
import type { ReactNode } from 'react';

export type InfoSection = { title: string; body: ReactNode };

// Plain reading page: a title, then short sections. Used for help and policy pages.
export default function InfoPage({ title, sections, action }: { title: string; sections: InfoSection[]; action?: { label: string; href: string } }) {
  return (
    <main className="info-page">
      <nav className="shop-breadcrumbs" aria-label="Breadcrumb"><ol><li><Link href="/">Home</Link></li><li><span aria-current="page">{title}</span></li></ol></nav>
      <h1>{title}</h1>
      <div className="info-sections">
        {sections.map((section) => <section key={section.title}><h2>{section.title}</h2><div className="info-body">{section.body}</div></section>)}
      </div>
      {action && <Link className="primary-button info-action" href={action.href}>{action.label}</Link>}
    </main>
  );
}
