/**
 * Shared CLI contract for one-off scripts that write to the database:
 * a plain run is a dry run; writing needs an explicit --apply; --force (which
 * overrides a protective guard such as "normalized_by IS NULL") additionally
 * needs --expect=<N>, the row count the dry run printed, like
 * scripts/prune-import-storage.ts.
 */
import { resolve } from "node:path";

export interface WriteMode {
  apply: boolean;
  force: boolean;
  expect: number | null;
}

export function parseWriteMode(argv: string[]): WriteMode {
  const apply = argv.includes("--apply");
  const force = argv.includes("--force");
  if (apply && argv.includes("--dry-run")) throw new Error("--dry-run and --apply are mutually exclusive");
  if (force && !apply) throw new Error("--force only works together with --apply (a plain run is a dry run)");

  const raw = argv.find((a) => a.startsWith("--expect="))?.slice("--expect=".length);
  let expect: number | null = null;
  if (raw !== undefined) {
    if (!/^\d+$/.test(raw)) throw new Error(`--expect must be a non-negative integer (got "${raw}")`);
    expect = Number(raw);
  }
  if (force && expect === null) throw new Error("--apply --force needs --expect=<N>, the row count the dry run printed");
  return { apply, force, expect };
}

export function assertExpected(actual: number, expect: number | null): void {
  if (expect !== actual) {
    throw new Error(`Aborting: --apply --force needs --expect=${actual} (got ${expect ?? "nothing"}). Nothing was written.`);
  }
}

/** `<dir>/<base>-20261217T100000Z.csv` — one file per run, so a second run never overwrites the first backup. */
export function timestampedBackupPath(dir: string, base: string, now: Date): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  return resolve(dir, `${base}-${stamp}.csv`);
}
