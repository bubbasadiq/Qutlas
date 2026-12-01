'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { catalogueProducts, catalogueCategories } from './site-data';

export default function MaterialCatalogue() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return catalogueProducts.filter((product) => {
      const searchable = [product.name, product.family, product.form, product.summary, ...product.tags].join(' ').toLowerCase();
      return (!normalized || searchable.includes(normalized)) && (category === 'all' || product.category === category);
    });
  }, [category, query]);

  return (
    <section className="catalogue-shell" aria-labelledby="catalogue-title">
      <div className="catalogue-intro">
        <div><p className="eyebrow">Material examples</p><h2 id="catalogue-title">Start with the material. Specify the requirement.</h2></div>
        <p>These are examples, not a stock list. Availability and specifications are confirmed before quotation.</p>
      </div>
      <div className="catalogue-toolbar">
        <label className="catalogue-search"><span className="sr-only">Search materials</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search steel, plywood, granite..." /></label>
        <label className="catalogue-filter"><span className="sr-only">Filter by material</span><select value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">All materials</option>{catalogueCategories.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      </div>
      <div className="catalogue-meta"><span>{results.length} {results.length === 1 ? 'example' : 'examples'}</span><span>Specifications confirmed per request</span></div>
      <div className="catalogue-results" aria-live="polite">
        {results.map((product) => <article className="catalogue-row" key={product.id}>
          <div className="catalogue-mark" aria-hidden="true">{product.code}</div>
          <div className="catalogue-result-copy"><div className="catalogue-result-heading"><div><p className="catalogue-kicker">{product.family} · {product.form}</p><h3>{product.name}</h3></div><span className="status-pill status-to-confirm">To confirm</span></div><p>{product.summary}</p><dl className="spec-list">{product.specs.map((spec) => <div key={spec.label}><dt>{spec.label}</dt><dd>{spec.value}</dd></div>)}</dl><div className="catalogue-row-actions"><Link href={`/project?material=${product.material}&item=${encodeURIComponent(product.name)}`}>Request this material</Link><span>{product.sellingUnit}</span></div></div>
        </article>)}
      </div>
      {results.length === 0 && <div className="catalogue-empty"><strong>No matching example.</strong><p>Tell us what you need and we can review a sourced or custom option.</p><Link className="primary-button" href="/project">Request a quote</Link></div>}
    </section>
  );
}
