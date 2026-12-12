export function SearchForm({ defaultValue = '' }: { defaultValue?: string }) {
  return (
    <form className="shop-search" action="/shop/search/" role="search">
      <label className="sr-only" htmlFor="shop-search-input">Search the shop</label>
      <input id="shop-search-input" name="q" type="search" defaultValue={defaultValue} placeholder="Search by product name or item number" autoComplete="off" />
      <button type="submit" className="primary-button">Search</button>
    </form>
  );
}
