// Pure (no I/O) logic of scripts/scrape-tenda-atacado-prices.ts, split out so it can be unit-tested.
const API_STORE_BASE = 'https://api.tendaatacado.com.br/api/public/store';

// Maps each department to our internal categories.id taxonomy (12 rows —
// see the `categories` table). "Marca própria" is a cross-cutting private-
// label collection (spans Mercearia/Limpeza/etc. per the DEPARTMENTS
// comment above) with no single correct category, so it falls to
// cat_outros rather than guessing.
export const DEPARTMENT_TO_CATEGORY: Record<string, string> = {
  'Marca própria': 'cat_outros',
  'Food Service': 'cat_alimentos',
  'Fit e Saudável': 'cat_alimentos',
  Bebidas: 'cat_bebidas',
  Mercearia: 'cat_alimentos',
  Congelados: 'cat_congelados',
  'Frios e Laticínios': 'cat_laticinios',
  'Carnes, Aves e Peixes': 'cat_carnes',
  Limpeza: 'cat_limpeza',
  'Higiene e Perfumaria': 'cat_higiene',
  Bebê: 'cat_bebes',
  Bomboniere: 'cat_alimentos',
  'Pães e Bolos': 'cat_padaria',
  Hortifrúti: 'cat_hortifruti',
  Bazar: 'cat_outros',
  'Pet Shop': 'cat_pet',
};

/** Standard EAN-13 check-digit validation (odd positions weight 1, even weight 3). */
export function isValidEan13(code: string | null | undefined): code is string {
  if (!code || !/^\d{13}$/.test(code)) return false;
  const digits = code.split('').map(Number);
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += digits[i] * (i % 2 === 0 ? 1 : 3);
  const checkDigit = (10 - (sum % 10)) % 10;
  return checkDigit === digits[12];
}

export interface TendaInventoryEntry {
  branchId: string;
  totalAvailable: number;
}

export interface TendaApiProduct {
  sku: string;
  barcode: string | null;
  name: string;
  url: string;
  price: number;
  brand: string | null;
  availability: string | null;
  inventory?: TendaInventoryEntry[];
  thumbnail?: string | null;
}

export interface TendaCategoryResponse {
  current_page: number;
  total_pages: number;
  total_products: number;
  products: TendaApiProduct[];
  error?: string;
}

export interface DiscoveredProduct {
  sku: string;
  barcode: string | null;
  name: string;
  brand: string | null;
  url: string;
  price: number;
  availability: string | null;
  mataoStock: number | null; // null = branch not found in inventory[] (unknown, not excluded)
  categoryId: string; // our internal categories.id, from the department this SKU was first seen under
  thumbnail: string | null;
}

export function buildCategoryUrl(deptId: number, link: string, page: number, cartId: string): string {
  return `${API_STORE_BASE}/category/${deptId}/products?query[link]=${encodeURIComponent(link)}&page=${page}&order=relevance&save=false&filters=false&cartId=${encodeURIComponent(cartId)}`;
}

/** Category for a department name; unknown departments fall back to cat_alimentos. */
export function categoryForDepartment(deptName: string): string {
  return DEPARTMENT_TO_CATEGORY[deptName] ?? 'cat_alimentos';
}

/** Maps one API product to our DiscoveredProduct; mataoStock is null when the branch is absent from inventory[]. */
export function toDiscoveredProduct(p: TendaApiProduct, branchId: string, deptName: string): DiscoveredProduct {
  const mataoInventory = p.inventory?.find((i) => i.branchId === branchId);
  return {
    sku: p.sku,
    barcode: p.barcode ?? null,
    name: p.name,
    brand: p.brand ?? null,
    url: p.url,
    price: p.price,
    availability: p.availability ?? null,
    mataoStock: mataoInventory ? mataoInventory.totalAvailable : null,
    categoryId: categoryForDepartment(deptName),
    thumbnail: p.thumbnail ?? null,
  };
}

/** Adds products not yet in bySku (first sighting wins, so a SKU keeps the category of the department it was first seen under); returns how many were new. */
export function ingestProducts(
  products: TendaApiProduct[],
  bySku: Map<string, DiscoveredProduct>,
  branchId: string,
  deptName: string,
): number {
  let added = 0;
  for (const p of products) {
    if (bySku.has(p.sku)) continue;
    bySku.set(p.sku, toDiscoveredProduct(p, branchId, deptName));
    added++;
  }
  return added;
}
