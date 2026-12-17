import { describe, expect, it } from 'vitest';
import { checkScrapeSanity, previousSkuCount } from '../../../scripts/lib/sanity-check';
import type { ScraperDb } from '../scraper-db';

const H = 3_600_000;
const NOW = Date.parse('2026-12-18T12:00:00Z');

/** In-memory store_prices.updated_at column for one store; only the two methods the baseline uses. */
function fakeDb(updatedAt: number[]): ScraperDb {
  return {
    countStorePricesSince: async (_s: string, sinceIso: string, untilIso?: string) =>
      updatedAt.filter((t) => t >= Date.parse(sinceIso) && (untilIso === undefined || t < Date.parse(untilIso))).length,
    latestStorePriceUpdateBefore: async (_s: string, beforeIso: string) => {
      const prior = updatedAt.filter((t) => t < Date.parse(beforeIso));
      return prior.length ? new Date(Math.max(...prior)).toISOString() : null;
    },
  } as unknown as ScraperDb;
}

/** `n` rows spread over the 40 minutes ending at `endMs` — one scraper run. */
const run = (endMs: number, n: number) => Array.from({ length: n }, (_, i) => endMs - (i / n) * 40 * 60_000);

describe('previousSkuCount (single-run baseline)', () => {
  it('Amarelinha: union of 3 runs in 72h (2492 rows touched) baselines at the last run, so 1378 does not fail', async () => {
    // Observed 2026-12-16/17: 3 runs, each touching ~1400-1600 distinct rows, union 2492 (most rows are re-touched).
    const rows = [...run(NOW - 58 * H, 1500), ...run(NOW - 43 * H, 1600), ...run(NOW - 24 * H, 1400)];
    const baseline = await previousSkuCount(fakeDb(rows), 's1', new Date(NOW));
    expect(baseline).toBe(1400);
    expect(checkScrapeSanity({ retailer: 'amarelinha', currentSkuCount: 1378, previousSkuCount: baseline, incompleteDepartments: [] }).ok).toBe(true);
  });

  it('a real 40% drop against the single previous run still fails', async () => {
    const baseline = await previousSkuCount(fakeDb([...run(NOW - 40 * H, 1500), ...run(NOW - 16 * H, 1500)]), 's1', new Date(NOW));
    expect(baseline).toBe(1500);
    expect(checkScrapeSanity({ retailer: 'amarelinha', currentSkuCount: 900, previousSkuCount: baseline, incompleteDepartments: [] }).ok).toBe(false);
  });

  it('is null when the store has no earlier rows (first run)', async () => {
    expect(await previousSkuCount(fakeDb([]), 's1', new Date(NOW))).toBeNull();
  });
});
