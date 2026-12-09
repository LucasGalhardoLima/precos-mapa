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
