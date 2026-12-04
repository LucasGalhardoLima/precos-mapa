// mobile/__tests__/hooks/search-analytics-store-id.test.ts
//
// Defect (Metro log, busca "leite" no simulador):
//   [analytics] insert refused: search_result_viewed
//   invalid input syntax for type uuid: "Jaú Serve"
// app/index.tsx passed each result's winnerStoreName (a display name) to
// trackSearch, which writes it into analytics_events.store_id (uuid). Every
// search_result_viewed row (decisão 15) was refused by Postgres, and
// search_performed.metadata.store_ids carried names instead of ids.
// The seam is mapSearchRow: it must expose the winner's store id so the screen
// has something to send that is not a label.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));

import { mapSearchRow, type RawSearchRow, type RawPriceEntry } from '@/hooks/use-search';

const TODAY = new Date().toISOString();
const SAVEGNAGO_ID = 'd5912ae4-2aa3-44e6-bcf6-9d6503c57bfe';
const JAU_ID = '11111111-1111-4111-8111-111111111111';

function entry(storeId: string, storeName: string, price: number): RawPriceEntry {
  return { store_id: storeId, store_name: storeName, price, last_price_date: TODAY } as RawPriceEntry;
}

function row(prices: RawPriceEntry[]): RawSearchRow {
  return {
    product_id: 'leite-1l',
    product_name: 'Leite Integral 1 L',
    brand: null,
    image_url: null,
    has_active_price: true,
    cheapest_price: Math.min(...prices.map((p) => p.price)),
    prices,
  } as unknown as RawSearchRow;
}

describe('mapSearchRow — winner store id for analytics', () => {
  it('exposes the id of the cheapest store, not just its name', () => {
    const result = mapSearchRow(row([entry(JAU_ID, 'Jaú Serve', 5.49), entry(SAVEGNAGO_ID, 'Savegnago', 4.99)]));
    expect(result.winnerStoreName).toBe('Savegnago');
    expect((result as { winnerStoreId?: string | null }).winnerStoreId).toBe(SAVEGNAGO_ID);
  });

  it('has no winner id when there is no price today', () => {
    const result = mapSearchRow({ ...row([entry(JAU_ID, 'Jaú Serve', 5.49)]), has_active_price: false });
    expect((result as { winnerStoreId?: string | null }).winnerStoreId).toBeNull();
  });
});
