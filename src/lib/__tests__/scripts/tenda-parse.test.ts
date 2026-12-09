// Lives under src/ because vitest.config only includes src/**/__tests__/**.
import { describe, it, expect } from 'vitest';
import {
  DEPARTMENT_TO_CATEGORY,
  buildCategoryUrl,
  categoryForDepartment,
  ingestProducts,
  isValidEan13,
  toDiscoveredProduct,
  type DiscoveredProduct,
  type TendaApiProduct,
  type TendaCategoryResponse,
} from '../../../../scripts/lib/tenda-parse';

const MATAO = 'branch-matao';

function product(over: Partial<TendaApiProduct> = {}): TendaApiProduct {
  return {
    sku: '1001',
    barcode: '4006381333931',
    name: 'Arroz Tipo 1 5kg',
    url: 'https://www.tendaatacado.com.br/produto/arroz-tipo-1-5kg',
    price: 27.9,
    brand: 'Tio Joao',
    availability: 'available',
    inventory: [
      { branchId: 'other', totalAvailable: 3 },
      { branchId: MATAO, totalAvailable: 42 },
    ],
    thumbnail: 'https://cdn.example/arroz.jpg',
    ...over,
  };
}

describe('isValidEan13', () => {
  it('accepts a valid EAN-13', () => {
    expect(isValidEan13('4006381333931')).toBe(true);
  });
  it('rejects a bad check digit', () => {
    expect(isValidEan13('4006381333932')).toBe(false);
  });
  it('rejects wrong length, non-digits, null, undefined and empty', () => {
    expect(isValidEan13('400638133393')).toBe(false);
    expect(isValidEan13('40063813339a1')).toBe(false);
    expect(isValidEan13(null)).toBe(false);
    expect(isValidEan13(undefined)).toBe(false);
    expect(isValidEan13('')).toBe(false);
  });
});

describe('buildCategoryUrl', () => {
  it('builds the listing URL with page and cartId', () => {
    expect(buildCategoryUrl(12, 'mercearia', 3, 'cart-1')).toBe(
      'https://api.tendaatacado.com.br/api/public/store/category/12/products?query[link]=mercearia&page=3&order=relevance&save=false&filters=false&cartId=cart-1',
    );
  });
  it('url-encodes link and cartId', () => {
    const url = buildCategoryUrl(1, 'a b/c', 1, 'x&y=z');
    expect(url).toContain('query[link]=a%20b%2Fc');
    expect(url).toContain('cartId=x%26y%3Dz');
  });
});

describe('categoryForDepartment', () => {
  it('maps known departments, including accented names', () => {
    expect(categoryForDepartment('Bebidas')).toBe('cat_bebidas');
    expect(categoryForDepartment('Hortifrúti')).toBe('cat_hortifruti');
    expect(categoryForDepartment('Marca própria')).toBe('cat_outros');
  });
  it('falls back to cat_alimentos for unknown departments', () => {
    expect(categoryForDepartment('Departamento Novo')).toBe('cat_alimentos');
  });
  it('covers all 16 departments', () => {
    expect(Object.keys(DEPARTMENT_TO_CATEGORY)).toHaveLength(16);
  });
});

describe('toDiscoveredProduct', () => {
  it('maps a full product with Matão stock from the right branch', () => {
    expect(toDiscoveredProduct(product(), MATAO, 'Mercearia')).toEqual({
      sku: '1001',
      barcode: '4006381333931',
      name: 'Arroz Tipo 1 5kg',
      brand: 'Tio Joao',
      url: 'https://www.tendaatacado.com.br/produto/arroz-tipo-1-5kg',
      price: 27.9,
      availability: 'available',
      mataoStock: 42,
      categoryId: 'cat_alimentos',
      thumbnail: 'https://cdn.example/arroz.jpg',
    });
  });
  it('keeps mataoStock null (unknown, not zero) when the branch is missing from inventory', () => {
    expect(toDiscoveredProduct(product({ inventory: [{ branchId: 'other', totalAvailable: 9 }] }), MATAO, 'Bebidas').mataoStock).toBeNull();
  });
  it('keeps mataoStock null when inventory is absent or empty', () => {
    expect(toDiscoveredProduct(product({ inventory: undefined }), MATAO, 'Bebidas').mataoStock).toBeNull();
    expect(toDiscoveredProduct(product({ inventory: [] }), MATAO, 'Bebidas').mataoStock).toBeNull();
  });
  it('keeps a real zero stock as 0', () => {
    expect(toDiscoveredProduct(product({ inventory: [{ branchId: MATAO, totalAvailable: 0 }] }), MATAO, 'Bebidas').mataoStock).toBe(0);
  });
  it('normalizes missing barcode/brand/availability/thumbnail to null', () => {
    const p = toDiscoveredProduct(
      product({ barcode: null, brand: null, availability: null, thumbnail: undefined }),
      MATAO,
      'Bebidas',
    );
    expect(p.barcode).toBeNull();
    expect(p.brand).toBeNull();
    expect(p.availability).toBeNull();
    expect(p.thumbnail).toBeNull();
  });
});

describe('ingestProducts', () => {
  const page1: TendaCategoryResponse = {
    current_page: 1,
    total_pages: 2,
    total_products: 3,
    products: [
      product({ sku: 'A' }),
      product({ sku: 'B', barcode: null, inventory: undefined }),
      product({ sku: 'A', price: 99 }), // duplicate sku inside the same page
    ],
  };

  it('returns 0 and leaves the map untouched for an empty page', () => {
    const bySku = new Map<string, DiscoveredProduct>();
    expect(ingestProducts([], bySku, MATAO, 'Bebidas')).toBe(0);
    expect(bySku.size).toBe(0);
  });

  it('dedupes by sku, first sighting wins, and counts only new ones', () => {
    const bySku = new Map<string, DiscoveredProduct>();
    expect(ingestProducts(page1.products, bySku, MATAO, 'Bebidas')).toBe(2);
    expect([...bySku.keys()]).toEqual(['A', 'B']);
    expect(bySku.get('A')!.price).toBe(27.9);
    expect(bySku.get('B')!.barcode).toBeNull();
    expect(bySku.get('B')!.mataoStock).toBeNull();
  });

  it('does not overwrite a sku already seen in another department (keeps first category)', () => {
    const bySku = new Map<string, DiscoveredProduct>();
    ingestProducts([product({ sku: 'A' })], bySku, MATAO, 'Bebidas');
    const added = ingestProducts([product({ sku: 'A' }), product({ sku: 'C' })], bySku, MATAO, 'Limpeza');
    expect(added).toBe(1);
    expect(bySku.get('A')!.categoryId).toBe('cat_bebidas');
    expect(bySku.get('C')!.categoryId).toBe('cat_limpeza');
  });

  it('does not overwrite entries restored from a checkpoint', () => {
    const restored = toDiscoveredProduct(product({ sku: 'A', price: 1 }), MATAO, 'Bebidas');
    const bySku = new Map([['A', restored]]);
    expect(ingestProducts([product({ sku: 'A', price: 2 })], bySku, MATAO, 'Bebidas')).toBe(0);
    expect(bySku.get('A')!.price).toBe(1);
  });
});
