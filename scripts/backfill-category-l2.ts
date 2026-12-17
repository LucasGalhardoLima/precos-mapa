/**
 * Catalog normalization, phase B — assigns products.category_l2 without an LLM.
 *
 *   1. savegnago_tree: walks Savegnago's whole category tree (same requests as
 *      the daily scraper) and, for every product with a valid EAN, resolves its
 *      category_l2 from the leaves it is listed under (see
 *      src/lib/savegnago-leaf-category.ts; conflicting leaves assign nothing).
 *      Products are matched to our catalog by exact EAN; Savegnago items
 *      without an EAN are left for the LLM pass.
 *   1b. refine: name-based corrections on top of the leaf (refineCategoryL2: baby
 *      Higiene products, paper towels, defensivo). --refine-only re-applies them to
 *      the rows already written by savegnago_tree or llm, without walking the site.
 *   2. ean_inherit: a product with no category whose EAN equals a
 *      tree-assigned product's EAN after zero-padding to 14 digits (products.ean
 *      is unique, so the same EAN can only be a *different row* when the
 *      retailers wrote it with different padding) inherits that category.
 *
 * Idempotent: a row with normalized_by set is never touched unless --force.
 *
 * Safe by default: a plain run is a DRY RUN (no writes). Writing needs --apply.
 * --force drops the "normalized_by IS NULL" guard and so overwrites values set by
 * the LLM, ean_inherit or by hand; it needs --apply and --expect=<N>, the row
 * count the dry run printed for "--force would touch", so a changed table aborts
 * instead of overwriting (same pattern as scripts/prune-import-storage.ts).
 *
 * Usage (Node 20+):
 *   npx tsx --env-file=.env.local scripts/backfill-category-l2.ts            # dry run
 *   npx tsx --env-file=.env.local scripts/backfill-category-l2.ts --apply
 *   npx tsx --env-file=.env.local scripts/backfill-category-l2.ts --apply --force --expect=1234
 *   npx tsx --env-file=.env.local scripts/backfill-category-l2.ts --refine-only [--apply]
 */

import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  DELAY_MS, MATAO_POSTAL_CODE, MAX_RESULTS_PER_CATEGORY, PAGE_SIZE,
  buildVtexSegmentCookie, fetchCategoryPage, fetchLeafCategories, isValidEan, resolveSellerId, sleep,
} from "../src/lib/savegnago-vtex";
import { refineCategoryL2 } from "../src/lib/category-refinement";
import { loadLeafCategoryMap, resolveCategoryL2 } from "../src/lib/savegnago-leaf-category";
import { assertExpected, parseWriteMode, timestampedBackupPath, type WriteMode } from "./lib/write-guard";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

let mode: WriteMode;
try {
  mode = parseWriteMode(process.argv.slice(2));
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
const DRY_RUN = !mode.apply;
const FORCE = mode.force;
const REFINE_ONLY = process.argv.includes("--refine-only");
const CHUNK = 200;
const REVIEW_FILE = resolve(process.cwd(), "scripts/.scrape-category-l2-review.csv");

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

function chunks<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

const pad14 = (ean: string) => ean.padStart(14, "0");

async function walkTree(): Promise<{ bySlug: Map<string, Set<string>>; stats: Record<string, number>; review: string[] }> {
  const leafMap = loadLeafCategoryMap();
  const leaves = await fetchLeafCategories();
  const cookie = buildVtexSegmentCookie(await resolveSellerId(MATAO_POSTAL_CODE));

  const seen = new Set<string>();
  const bySlug = new Map<string, Set<string>>();
  const stats: Record<string, number> = { products: 0, withEan: 0, noEan: 0, assigned: 0, conflict: 0, unmapped: 0, unknown_leaf: 0 };
  const review = ["ean,name,decision,categories_ids"];

  for (const [i, leaf] of leaves.entries()) {
    let from = 0;
    let count = 0;
    while (from < MAX_RESULTS_PER_CATEGORY) {
      const page = await fetchCategoryPage(leaf.idPath, from, from + PAGE_SIZE - 1, cookie);
      await sleep(DELAY_MS);
      if (page.length === 0) break;
      for (const p of page) {
        count++;
        if (seen.has(p.productId)) continue;
        seen.add(p.productId);
        stats.products++;
        const ean = (p.items ?? []).map((it) => it.ean).find((e) => isValidEan(e));
        if (!ean) {
          stats.noEan++;
          continue;
        }
        stats.withEan++;
        const decision = resolveCategoryL2(p.categoriesIds, leafMap);
        if (decision.slug !== null) {
          stats.assigned++;
          const slug = refineCategoryL2(decision.slug, p.productName);
          if (!bySlug.has(slug)) bySlug.set(slug, new Set());
          bySlug.get(slug)!.add(ean);
        } else {
          stats[decision.reason]++;
          review.push([ean, `"${p.productName.replace(/"/g, '""')}"`, decision.reason, `"${(p.categoriesIds ?? []).join(" ")}"`].join(","));
        }
      }
      if (page.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }
    if (count >= MAX_RESULTS_PER_CATEGORY) console.warn(`  [WARNING] "${leaf.path}" hit the ${MAX_RESULTS_PER_CATEGORY}-result cap`);
    if ((i + 1) % 25 === 0) console.log(`  ${i + 1}/${leaves.length} leaves, ${stats.products} products`);
  }
  return { bySlug, stats, review };
}

/** Rows the savegnago_tree step would touch under --force: every product with one of these EANs, normalized or not. */
async function countByEan(bySlug: Map<string, Set<string>>): Promise<number> {
  let n = 0;
  for (const eans of bySlug.values()) {
    for (const part of chunks([...eans], CHUNK)) {
      const { count, error } = await supabase.from("products").select("id", { count: "exact", head: true }).in("ean", part);
      if (error) throw new Error(`count by ean: ${error.message}`);
      n += count ?? 0;
    }
  }
  return n;
}

async function writeByEan(bySlug: Map<string, Set<string>>): Promise<number> {
  let written = 0;
  for (const [slug, eans] of bySlug) {
    for (const part of chunks([...eans], CHUNK)) {
      const q = supabase
        .from("products")
        .update({ category_l2: slug, normalized_by: "savegnago_tree", normalized_at: new Date().toISOString() })
        .in("ean", part);
      const { data, error } = await (FORCE ? q : q.is("normalized_by", null)).select("id");
      if (error) throw new Error(`update ${slug}: ${error.message}`);
      written += data?.length ?? 0;
    }
  }
  return written;
}

interface EanRow {
  id: string;
  ean: string;
  category_l2: string | null;
  normalized_by: string | null;
}

async function planInheritByPaddedEan(force: boolean): Promise<{ matched: number; idsBySlug: Map<string, string[]> }> {
  const rows: EanRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("products")
      .select("id, ean, category_l2, normalized_by")
      .not("ean", "is", null)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`read products: ${error.message}`);
    rows.push(...(data as EanRow[]));
    if (data.length < 1000) break;
  }

  const groups = new Map<string, EanRow[]>();
  for (const r of rows) {
    if (!/^\d+$/.test(r.ean)) continue;
    const key = pad14(r.ean);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }

  const idsBySlug = new Map<string, string[]>();
  let matched = 0;
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const donors = new Set(group.filter((r) => r.normalized_by === "savegnago_tree" && r.category_l2).map((r) => r.category_l2!));
    if (donors.size !== 1) continue;
    const slug = [...donors][0];
    for (const r of group) {
      if (force ? r.normalized_by === "savegnago_tree" : r.normalized_by !== null) continue;
      matched++;
      idsBySlug.set(slug, [...(idsBySlug.get(slug) ?? []), r.id]);
    }
  }

  return { matched, idsBySlug };
}

async function writeInherit(idsBySlug: Map<string, string[]>): Promise<number> {
  let written = 0;
  for (const [slug, ids] of idsBySlug) {
    for (const part of chunks(ids, CHUNK)) {
      const q = supabase
        .from("products")
        .update({ category_l2: slug, normalized_by: "ean_inherit", normalized_at: new Date().toISOString() })
        .in("id", part);
      const { data, error } = await (FORCE ? q : q.is("normalized_by", null)).select("id");
      if (error) throw new Error(`inherit ${slug}: ${error.message}`);
      written += data?.length ?? 0;
    }
  }
  return written;
}

interface TreeRow {
  id: string;
  name: string;
  category_l2: string;
}

/** Applies refineCategoryL2 to rows already written by savegnago_tree or llm. Keeps a CSV of the old values. */
async function refineExistingTreeRows(): Promise<void> {
  const rows: TreeRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("products")
      .select("id, name, category_l2")
      .in("normalized_by", ["savegnago_tree", "llm"])
      .not("category_l2", "is", null)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`read tree rows: ${error.message}`);
    rows.push(...(data as TreeRow[]));
    if (data.length < 1000) break;
  }

  const idsBySlug = new Map<string, string[]>();
  const changes: string[] = ["id,name,old_category_l2,new_category_l2"];
  const moves = new Map<string, number>();
  for (const r of rows) {
    const next = refineCategoryL2(r.category_l2, r.name);
    if (next === r.category_l2) continue;
    idsBySlug.set(next, [...(idsBySlug.get(next) ?? []), r.id]);
    changes.push([r.id, `"${r.name.replace(/"/g, '""')}"`, r.category_l2, next].join(","));
    const key = `${r.category_l2} -> ${next}`;
    moves.set(key, (moves.get(key) ?? 0) + 1);
  }

  // Timestamped so a second run cannot overwrite the first run's old values; written
  // only on --apply and before the DB write, so a failed write still leaves the revert file.
  const file = DRY_RUN
    ? resolve(process.cwd(), "scripts/.scrape-refine-dryrun.csv")
    : timestampedBackupPath(resolve(process.cwd(), "scripts"), ".scrape-refine-backup", new Date());
  writeFileSync(file, changes.join("\n"));
  console.log(`refine: ${rows.length} tree rows read, ${changes.length - 1} would change. ${DRY_RUN ? "Diff" : "Old values"}: ${file}`);
  for (const [key, n] of [...moves].sort((a, b) => b[1] - a[1])) console.log(`  ${n}  ${key}`);
  if (DRY_RUN) return;

  let written = 0;
  for (const [slug, ids] of idsBySlug) {
    for (const part of chunks(ids, CHUNK)) {
      const { data, error } = await supabase
        .from("products")
        .update({ category_l2: slug, normalized_at: new Date().toISOString() })
        .in("id", part)
        .in("normalized_by", ["savegnago_tree", "llm"])
        .select("id");
      if (error) throw new Error(`refine ${slug}: ${error.message}`);
      written += data?.length ?? 0;
    }
  }
  console.log(`refine: ${written} rows updated.`);
}

async function main() {
  console.log(`Target: ${new URL(SUPABASE_URL!).host}`);
  console.log(`${DRY_RUN ? "DRY RUN — no writes (add --apply to write)" : FORCE ? "APPLY --force" : "APPLY"}\n`);
  if (REFINE_ONLY) {
    await refineExistingTreeRows();
    return;
  }
  const { bySlug, stats, review } = await walkTree();
  writeFileSync(REVIEW_FILE, review.join("\n"));
  console.log("Tree walk:", stats, `\nUnassigned-product review: ${REVIEW_FILE}`);

  const inherit = await planInheritByPaddedEan(FORCE);

  if (DRY_RUN || FORCE) {
    // The number --force would overwrite (already-normalized rows included), so the
    // operator can pass it back as --expect=N and the apply aborts if the table moved.
    const forceInherit = FORCE ? inherit : await planInheritByPaddedEan(true);
    const total = (await countByEan(bySlug)) + forceInherit.matched;
    if (DRY_RUN) {
      console.log(`Would write ${[...bySlug.values()].reduce((n, s) => n + s.size, 0)} EANs across ${bySlug.size} categories.`);
      console.log(`ean_inherit: ${inherit.matched} candidate rows.`);
      console.log(`--force would touch ${total} rows (overwrites LLM/ean_inherit/manual values). To do that: --apply --force --expect=${total}`);
      return;
    }
    assertExpected(total, mode.expect);
  }

  console.log(`savegnago_tree: ${await writeByEan(bySlug)} products updated.`);
  console.log(`ean_inherit: ${inherit.matched} candidate rows, ${await writeInherit(inherit.idsBySlug)} updated.`);
}

main().catch((err) => {
  console.error("Fatal error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
