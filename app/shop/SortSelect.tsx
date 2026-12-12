'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

const options = [
  ['featured', 'Featured'],
  ['price-asc', 'Price, low to high'],
  ['price-desc', 'Price, high to low'],
  ['newest', 'Newest'],
  ['name', 'Name, A to Z'],
] as const;

export default function SortSelect({ value, featuredLabel = 'Featured' }: { value: string; featuredLabel?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <label className="shop-sort">
      <span>Sort by</span>
      <select
        value={value}
        onChange={(event) => {
          const next = new URLSearchParams(params.toString());
          next.delete('after');
          if (event.target.value === 'featured') next.delete('sort'); else next.set('sort', event.target.value);
          const query = next.toString();
          router.push(query ? `${pathname}?${query}` : pathname);
        }}
      >
        {options.map(([key, label]) => <option key={key} value={key}>{key === 'featured' ? featuredLabel : label}</option>)}
      </select>
    </label>
  );
}
