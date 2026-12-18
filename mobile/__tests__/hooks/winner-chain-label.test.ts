// Defect (screenshots 2026-11-12, resultado-lista-sem-teclado): Resultado shows
// "só no Tenda Atacado - Mat…" / "menor no Tenda Atacado -…" — the raw branch
// name — while the Resposta says "Tenda". The app promises 4 chains, not
// branches (docs/poup-mlp-decisoes.md, "ONDE agrupa por rede"). Same raw name
// feeds Raiz's "Hoje o {chain} tem o menor preço…" tally, which would split
// one chain's wins across branches. Producers of winnerStoreName: mapSearchRow
// and resolveTrackedRow.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import { mapSearchRow, type RawSearchRow } from '@/hooks/use-search';
import { resolveTrackedRow } from '@/lib/tracked-summary';

const TODAY = new Date().toISOString();
const entry = (storeName: string, price: number) => ({ store_id: `id-${storeName}`, store_name: storeName, price, last_price_date: TODAY });

describe('winnerStoreName is the chain label, not the branch name', () => {
  it('mapSearchRow: a Tenda branch wins as "Tenda"', () => {
    const row = {
      product_id: 'p1', product_name: 'Arroz Camil 1kg', brand: null, image_url: null,
      has_active_price: true, cheapest_price: 5,
      prices: [entry('Tenda Atacado - Matão', 5), entry('Savegnago', 6)],
    } as unknown as RawSearchRow;
    expect(mapSearchRow(row).winnerStoreName).toBe('Tenda');
  });

  it('mapSearchRow: an Amarelinha branch wins as "Amarelinha"', () => {
    const row = {
      product_id: 'p1', product_name: 'Arroz Camil 1kg', brand: null, image_url: null,
      has_active_price: true, cheapest_price: 5,
      prices: [entry('Amarelinha Loja 21 Flamboyant', 5)],
    } as unknown as RawSearchRow;
    expect(mapSearchRow(row).winnerStoreName).toBe('Amarelinha');
  });

  it('resolveTrackedRow (Raiz): a tracked item won by a Tenda branch credits "Tenda"', async () => {
    const rec = { id: 't1', product_id: 'p1', category_label: null, category_size: null, products: { name: 'Leite Italac 1L', size_value: 1000, size_unit: 'ml' } };
    const row = await resolveTrackedRow(rec as never, {
      productPrices: async () => [entry('Tenda Atacado - Matão', 5)],
      genericSearch: async () => [],
    } as never);
    expect(row.winnerStoreName).toBe('Tenda');
  });
});
