import { describe, it, expect, vi } from 'vitest';
import type { Client } from 'pg';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createDirectScraperDb, createRestScraperDb, type StorePriceRow } from '../scraper-db';

const ROW: StorePriceRow = { productId: 'p', storeId: 's', price: 1, isPromo: false, source: 'crawler', confidence: 1, validUntil: null };

// A swallowed write error used to look identical to a written row to every
// caller, so a dead DB connection produced a "successful" run with no prices.
describe('upsertStorePrice reports whether the row was written', () => {
  it('direct: true on success, false when the query throws', async () => {
    const ok = createDirectScraperDb({ query: vi.fn().mockResolvedValue({ rows: [] }) } as unknown as Client);
    expect(await ok.upsertStorePrice(ROW)).toBe(true);
    const bad = createDirectScraperDb({ query: vi.fn().mockRejectedValue(new Error('connection terminated')) } as unknown as Client);
    expect(await bad.upsertStorePrice(ROW)).toBe(false);
  });

  it('REST: true on success, false when supabase returns an error', async () => {
    const mk = (error: unknown) => ({ from: () => ({ upsert: async () => ({ error }) }) }) as unknown as SupabaseClient;
    expect(await createRestScraperDb(mk(null)).upsertStorePrice(ROW)).toBe(true);
    expect(await createRestScraperDb(mk({ message: 'boom' })).upsertStorePrice(ROW)).toBe(false);
  });
});
