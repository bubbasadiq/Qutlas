import { getCatalogue, getCollectionCards, getMenu, shopConfigured, type ProductCard } from './shopify';
import { departmentsFrom } from '../shop/components';

export type DepartmentTile = { title: string; href: string; count: number; image: ProductCard['featuredImage'] };

// Everything the homepage needs from Shopify, gathered once at build time.
export async function getHomeData() {
  if (!shopConfigured) return null;
  const [menu, { products }] = await Promise.all([getMenu().catch(() => []), getCatalogue()]);
  const departments = departmentsFrom(menu);

  const tiles: DepartmentTile[] = [];
  for (const department of departments) {
    const handle = department.href.replace('/shop/', '').replace(/\/$/, '');
    const collection = await getCollectionCards(handle);
    if (!collection || !collection.products.length) continue;
    const withImage = collection.products.find((product) => product.featuredImage);
    tiles.push({ title: department.title, href: department.href, count: collection.products.length, image: withImage?.featuredImage ?? null });
  }

  // Product wall: one well-stocked, photographed product from each department, then fill to nine.
  const wall: ProductCard[] = [];
  for (const department of departments) {
    const collection = await getCollectionCards(department.href.replace('/shop/', '').replace(/\/$/, ''));
    const pick = collection?.products.find((product) => product.featuredImage && product.availableForSale && !wall.some((item) => item.id === product.id));
    if (pick) wall.push(pick);
  }
  const extra = await getCollectionCards('cordless-power-tools');
  for (const product of extra?.products ?? []) {
    if (wall.length >= 9) break;
    if (product.featuredImage && !wall.some((item) => item.id === product.id)) wall.push(product);
  }

  const rows = await Promise.all([
    getCollectionCards('cordless-power-tools', 4),
    getCollectionCards('lighting-and-electrical', 4),
    getCollectionCards('hand-tools', 4),
  ]);

  const brands = ['jadever', 'liper'];
  const brandTiles = (await Promise.all(brands.map((handle) => getCollectionCards(handle)))).flatMap((collection) =>
    collection && collection.products.length ? [{ title: collection.title, href: `/shop/${collection.handle}`, count: collection.products.length, images: collection.products.filter((product) => product.featuredImage).slice(0, 3).map((product) => product.featuredImage!) }] : []);

  return { departments: tiles, wall: wall.slice(0, 9), rows: rows.filter((row): row is NonNullable<typeof row> => Boolean(row && row.products.length >= 4)), brands: brandTiles, total: products.length };
}
