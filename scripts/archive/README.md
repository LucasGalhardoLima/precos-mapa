# Archived scripts

One-off scripts that are no longer part of any workflow. Kept for history; not
maintained. Run from the repo root (imports were adjusted to `../../src/...`), and
read the file first: several write to the database and predate the
dry-run-by-default convention used in `scripts/` (see `scripts/lib/write-guard.ts`).

| File | Why it was archived |
| --- | --- |
| `backfill-product-size.ts` | Superseded. Sizes are now parsed at product creation, `scripts/reparse-product-size.ts` covers fix-ups after parser changes, and this script ignores `categoryL2`. |
| `llm-backfill-product-size.ts` | Superseded by `scripts/normalize-catalog-llm.ts` (catalog normalization via LLM). |
| `enrich-top-500-store-prices.ts` | Stale. Its header says `store_prices` is empty in production, so its premise no longer holds. |
| `backfill-cosmos-for-import.ts` | One-off, tied to a single `pdf_import` id; parked. |
| `enrich-images-from-retailers.ts` | Parked experiment (`APPLY_TO_DB = false`): proposes image matches to a review CSV only. |

None of these was referenced by `package.json`, `.github/workflows` or other scripts when archived.
