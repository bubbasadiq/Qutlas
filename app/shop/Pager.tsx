import Link from 'next/link';
import type { PageInfo } from '../lib/shopify';

export default function Pager({ basePath, params, pageInfo, isFirstPage }: { basePath: string; params: Record<string, string | undefined>; pageInfo: PageInfo; isFirstPage: boolean }) {
  if (!pageInfo.hasNextPage && isFirstPage) return null;
  const build = (after?: string | null) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value && key !== 'after') query.set(key, value);
    if (after) query.set('after', after);
    const text = query.toString();
    return text ? `${basePath}?${text}` : basePath;
  };
  return (
    <nav className="shop-pager" aria-label="More products">
      {!isFirstPage && <Link className="shop-pager-link" href={build()}>Back to the start</Link>}
      {pageInfo.hasNextPage && pageInfo.endCursor && <Link className="primary-button" href={build(pageInfo.endCursor)}>Next 24 products</Link>}
    </nav>
  );
}
