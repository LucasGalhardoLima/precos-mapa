import { createClient } from '@supabase/supabase-js';

async function main() {
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

// UTC day start: created_at/updated_at are timestamptz and the scrapers run on UTC (GH Actions),
// so a local-midnight cutoff would shift the window by the operator's offset.
const startOfDay = new Date();
startOfDay.setUTCHours(0, 0, 0, 0);
const iso = startOfDay.toISOString();

const results = await Promise.all([
  supabase.from('products').select('*', { count: 'exact', head: true }).gte('created_at', iso),
  supabase.from('products').select('*', { count: 'exact', head: true }).gte('updated_at', iso),
  supabase.from('products').select('*', { count: 'exact', head: true }).gte('created_at', iso).not('reference_price', 'is', null),
  supabase.from('products').select('*', { count: 'exact', head: true }).gte('updated_at', iso).not('reference_price', 'is', null),
  supabase.from('products').select('*', { count: 'exact', head: true }),
  supabase.from('products').select('*', { count: 'exact', head: true }).not('reference_price', 'is', null),
  supabase.from('pdf_imports').select('*', { count: 'exact', head: true }).gte('created_at', iso),
  supabase.from('pdf_imports').select('*', { count: 'exact', head: true }).gte('created_at', iso).eq('status', 'completed'),
  supabase.from('store_prices').select('*', { count: 'exact', head: true }).gte('created_at', iso),
  supabase.from('store_prices').select('*', { count: 'exact', head: true }).gte('updated_at', iso),
  supabase.from('pdf_imports').select('id, filename, status, ofertas_count, processed_at, store_id').gte('created_at', iso).order('created_at', { ascending: false }),
]);
const failed = results.find((r) => r.error);
if (failed?.error) throw new Error(`query failed: ${failed.error.message}`);
const [
  { count: createdToday },
  { count: updatedToday },
  { count: createdWithPrice },
  { count: updatedWithPriceToday },
  { count: totalProducts },
  { count: totalWithPrice },
  { count: pdfImportsToday },
  { count: pdfImportsCompleted },
  { count: storePricesCreatedToday },
  { count: storePricesUpdatedToday },
  { data: pdfImports },
] = results;

// PostgREST caps a response at 1000 rows, so a single select undercounts: page through.
// (A count query cannot give DISTINCT product_id, hence the paging.)
const distinctProducts = new Set<string>();
for (let from = 0; ; from += 1000) {
  const { data, error } = await supabase
    .from('store_prices')
    .select('product_id')
    .gte('updated_at', iso)
    .order('id')
    .range(from, from + 999);
  if (error) throw new Error(`store_prices distinct products: ${error.message}`);
  for (const r of data ?? []) distinctProducts.add(r.product_id);
  if ((data?.length ?? 0) < 1000) break;
}

console.log(`Today (UTC, since ${iso}):`);
console.log(`  Products created:        ${createdToday}`);
console.log(`  Products updated:        ${updatedToday}`);
console.log(`  Products w/ price (new): ${createdWithPrice}`);
console.log(`  Products w/ price (upd): ${updatedWithPriceToday}`);
console.log();
console.log(`PDF imports today:`);
console.log(`  Total:                   ${pdfImportsToday}`);
console.log(`  Completed:               ${pdfImportsCompleted}`);
console.log(`  store_prices created:    ${storePricesCreatedToday}`);
console.log(`  store_prices touched:    ${storePricesUpdatedToday}`);
console.log(`  Distinct products:       ${distinctProducts.size}`);
console.log();
console.log(`Per-import breakdown:`);
for (const imp of pdfImports ?? []) {
  console.log(`  [${imp.status}] ${imp.filename} — ${imp.ofertas_count ?? 0} ofertas (store=${imp.store_id?.slice(0, 8)})`);
}
console.log();
console.log(`Catalog totals:`);
console.log(`  Products:                ${totalProducts}`);
console.log(`  Products w/ price:       ${totalWithPrice}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
