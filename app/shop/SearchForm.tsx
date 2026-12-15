export function SearchForm({ defaultValue = '', id = 'shop-search-input', className = 'shop-search', buttonLabel = 'Search' }: { defaultValue?: string; id?: string; className?: string; buttonLabel?: string }) {
  return (
    <form className={className} action="/shop/search/" role="search">
      <label className="sr-only" htmlFor={id}>Search the shop</label>
      <input id={id} name="q" type="search" defaultValue={defaultValue} placeholder="Search by product name or item number" autoComplete="off" />
      <button type="submit" className="primary-button">{buttonLabel}</button>
    </form>
  );
}
