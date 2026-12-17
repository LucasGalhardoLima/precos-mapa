import type { ScraperDb } from '../../src/lib/scraper-db';

/**
 * End-of-run sanity check shared by scripts/scrape-*-prices.ts. A scraper can
 * finish "green" with incomplete data (2026-12-09: Tenda lost 4 Congelados
 * pages, job was success) — this turns that into a failing exit code or a
 * visible GitHub annotation.
 */
export interface SanityInput {
  retailer: string;
  currentSkuCount: number;
  /** null/0 = no baseline available; the drop check is skipped. */
  previousSkuCount: number | null;
  incompleteDepartments: string[];
}

export interface SanityResult {
  ok: boolean;
  warnings: string[];
  failures: string[];
}

export const MAX_SKU_DROP = 0.3;

export function checkScrapeSanity(input: SanityInput): SanityResult {
  const { retailer, currentSkuCount, previousSkuCount, incompleteDepartments } = input;
  const warnings = incompleteDepartments.map((d) => `${retailer}: department "${d}" is incomplete (pages failed after retry)`);
  const failures: string[] = [];
  if (previousSkuCount && currentSkuCount < previousSkuCount * (1 - MAX_SKU_DROP)) {
    const pct = Math.round((1 - currentSkuCount / previousSkuCount) * 100);
    failures.push(`${retailer}: SKU count dropped ${pct}% (${previousSkuCount} -> ${currentSkuCount}), limit is ${MAX_SKU_DROP * 100}%`);
  }
  return { ok: failures.length === 0, warnings, failures };
}

/** Prints GitHub annotations; returns false when the run should fail. */
export function reportScrapeSanity(result: SanityResult): boolean {
  for (const w of result.warnings) console.log(`::warning::${w}`);
  for (const f of result.failures) console.log(`::error::${f}`);
  return result.ok;
}

// Baseline = rows written by the single most recent previous run, not everything touched in a time window (a 72h window is the
// UNION of ~3 runs and baselined Amarelinha at 2241 vs a real single run of ~1378 — false "dropped 39%" on 2026-12-16/17).
// updated_at is overwritten on each touch, so rows of the latest run cluster just before its max(updated_at): count the
// RUN_CLUSTER_HOURS before that max. 0 rows (first run, long gap) => null => the drop check is skipped.
// shortcut: runs are inferred from updated_at clustering, not recorded — a run longer than RUN_CLUSTER_HOURS is under-counted (lenient),
// two runs closer than that merge into one (over-counted), and a failed/partial previous run becomes the baseline — upgrade: persist
// per-run counts (a scrape_runs table, needs a migration approved by Lucas) and read the last successful one.
const RUN_CLUSTER_HOURS = 6;
export async function previousSkuCount(db: ScraperDb, storeId: string, now: Date = new Date()): Promise<number | null> {
  const before = now.toISOString();
  const latest = await db.latestStorePriceUpdateBefore(storeId, before);
  if (!latest) return null;
  const since = new Date(Date.parse(latest) - RUN_CLUSTER_HOURS * 3_600_000).toISOString();
  const n = await db.countStorePricesSince(storeId, since, before);
  return n > 0 ? n : null;
}

/** Counts rows written since `runStartedAt`, reports annotations, sets a non-zero exit code on failure. Skipped for DRY_RUN/--limit runs (their counts are meaningless). */
export async function finishScrapeSanity(
  db: ScraperDb,
  o: { retailer: string; storeId: string; runStartedAt: Date; previous: number | null; incompleteDepartments?: string[]; skip: boolean },
): Promise<void> {
  if (o.skip) return;
  const currentSkuCount = await db.countStorePricesSince(o.storeId, o.runStartedAt.toISOString());
  const result = checkScrapeSanity({
    retailer: o.retailer,
    currentSkuCount,
    previousSkuCount: o.previous,
    incompleteDepartments: o.incompleteDepartments ?? [],
  });
  // Always printed: a silent pass is indistinguishable from "the check never ran" when reading the log.
  console.log(`sanity: ${o.retailer} wrote ${currentSkuCount} rows, baseline ${o.previous ?? 'none (drop check skipped)'}, ${result.warnings.length} warning(s), ${result.failures.length} failure(s)`);
  if (!reportScrapeSanity(result)) process.exitCode = 1;
}
