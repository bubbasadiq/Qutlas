import Link from 'next/link';
import type { ReactNode } from 'react';

export type PageAction = { label: string; href: string };
export type PageSection = { title: string; body: ReactNode };

// Every page outside the shop uses this frame: breadcrumb, title, one line of intro, an optional
// photo and button, then short sections. Keep intros to one sentence and sections to a few lines.
export default function Page({
  title, name,
  intro,
  image,
  imageAlt = '',
  parent,
  action,
  secondary,
  sections,
  children,
}: {
  title: string;
  intro?: ReactNode;
  image?: string;
  imageAlt?: string;
  parent?: PageAction;
  name?: string;
  action?: PageAction;
  secondary?: PageAction;
  sections?: PageSection[];
  children?: ReactNode;
}) {
  return (
    <main className={`page${image ? ' page-has-image' : ''}`}>
      <nav className="shop-breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li><Link href="/">Home</Link></li>
          {parent && <li><Link href={parent.href}>{parent.label}</Link></li>}
          <li><span aria-current="page">{name ?? title}</span></li>
        </ol>
      </nav>
      <header className="page-head">
        <div>
          <h1>{title}</h1>
          {intro && <p className="page-intro">{intro}</p>}
          {(action || secondary) && (
            <div className="page-actions">
              {action && <PageLink className="primary-button" {...action} />}
              {secondary && <PageLink className="secondary-button" {...secondary} />}
            </div>
          )}
        </div>
        {image && <img className="page-image" src={image} alt={imageAlt} />}
      </header>
      {sections && sections.length > 0 && (
        <div className="page-sections">
          {sections.map((section) => (
            <section key={section.title}>
              <h2>{section.title}</h2>
              <div className="page-body">{section.body}</div>
            </section>
          ))}
        </div>
      )}
      {children}
    </main>
  );
}

function PageLink({ label, href, className }: PageAction & { className: string }) {
  return href.startsWith('/') ? <Link className={className} href={href}>{label}</Link> : <a className={className} href={href}>{label}</a>;
}
