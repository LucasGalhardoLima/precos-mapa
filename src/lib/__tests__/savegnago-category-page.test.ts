import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchCategoryPage } from '../savegnago-vtex';

const stubStatus = (status: number, body: unknown = []) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));

afterEach(() => vi.unstubAllGlobals());

// A non-OK page used to come back as [], which the scraper reads as "end of
// category" and checkpoints as completed — silently dropping the products.
describe('fetchCategoryPage', () => {
  it('returns the products on 200 and 206', async () => {
    stubStatus(200, [{ productId: '1' }]);
    expect(await fetchCategoryPage([1], 0, 49, 'c')).toHaveLength(1);
    stubStatus(206, [{ productId: '2' }]);
    expect(await fetchCategoryPage([1], 0, 49, 'c')).toHaveLength(1);
  });

  it('treats 400 as the 2500-result cap: empty page, not an error', async () => {
    stubStatus(400);
    expect(await fetchCategoryPage([1], 0, 49, 'c')).toEqual([]);
  });

  it('throws on a WAF 403 instead of reporting an empty category', async () => {
    stubStatus(403);
    await expect(fetchCategoryPage([1], 0, 49, 'c')).rejects.toThrow(/403/);
  });
});
