import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveSellerId } from '../savegnago-vtex';

// 2026-12-11: the regions API started listing the Campinas distribution seller
// ahead of the Matão store for CEP 15990005. Taking sellers[0] made every
// product "unavailable at this store" and the scrape wrote 0 rows.
const TWO_SELLERS = [
  { id: 'v2.X', sellers: [{ id: 'savegnagocampinas64' }, { id: 'savegnagoiomatao24' }] },
];

function stubRegions(body: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })));
}

afterEach(() => vi.unstubAllGlobals());

describe('resolveSellerId', () => {
  it('picks the seller matching the wanted city, not the first one listed', async () => {
    stubRegions(TWO_SELLERS);
    expect(await resolveSellerId('15990005', /matao/i)).toBe('savegnagoiomatao24');
  });

  it('fails loudly when several sellers are listed and none matches', async () => {
    stubRegions([{ id: 'v2.X', sellers: [{ id: 'savegnagocampinas64' }, { id: 'savegnagoribeirao10' }] }]);
    await expect(resolveSellerId('15990005', /matao/i)).rejects.toThrow(/matao/i);
  });
});
