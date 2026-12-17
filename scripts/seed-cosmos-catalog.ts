/**
 * One-time bulk seed script: populates the products table from Cosmos by Bluesoft.
 *
 * Safe by default: a plain run is a DRY RUN — it prints the plan and makes no Cosmos
 * calls (the token quota is scarce), no database writes and no checkpoint changes.
 * Writing needs --apply. Phase 1 only INSERTS EANs that do not exist yet
 * (ignoreDuplicates): it never overwrites name/category_id of products already in the
 * catalog (scraped products are the source of truth for those).
 *
 * Usage (Node 20+):
 *   npx tsx --env-file=.env.local scripts/seed-cosmos-catalog.ts            # dry run
 *   npx tsx --env-file=.env.local scripts/seed-cosmos-catalog.ts --apply
 *
 * Or with dotenv installed:
 *   npx tsx scripts/seed-cosmos-catalog.ts --apply  (requires dotenv in package.json)
 *
 * Required env vars (add to .env.local):
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *   COSMOS_API_TOKEN        (primary token)
 *   COSMOS_API_TOKEN_2      (secondary token — rotated to double daily quota)
 */

import { createClient } from '@supabase/supabase-js';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseWriteMode, type WriteMode } from './lib/write-guard';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const SUPABASE_URL          = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_KEY  = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const COSMOS_TOKENS         = [
  process.env.COSMOS_API_TOKEN   ?? '',
  process.env.COSMOS_API_TOKEN_2 ?? '',
  process.env.COSMOS_API_TOKEN_3 ?? '',
  process.env.COSMOS_API_TOKEN_4 ?? '',
].filter(Boolean);

const COSMOS_BASE           = 'https://api.cosmos.bluesoft.com.br';
const PER_PAGE              = 90;
const DELAY_MS              = 400; // polite delay between Cosmos calls
const CHECKPOINT_FILE       = resolve(process.cwd(), 'scripts/.seed-cosmos-checkpoint.json');

// ---------------------------------------------------------------------------
// Checkpoint helpers — skip terms already processed in prior runs
// ---------------------------------------------------------------------------

interface Checkpoint {
  processedTerms: string[]; // terms that completed (success or 0-results)
}

function loadCheckpoint(): Set<string> {
  if (!existsSync(CHECKPOINT_FILE)) return new Set();
  try {
    const data = JSON.parse(readFileSync(CHECKPOINT_FILE, 'utf-8')) as Checkpoint;
    return new Set(data.processedTerms ?? []);
  } catch {
    return new Set();
  }
}

function saveCheckpoint(processed: Set<string>): void {
  const data: Checkpoint = { processedTerms: [...processed].sort() };
  writeFileSync(CHECKPOINT_FILE, JSON.stringify(data, null, 2));
}

// ---------------------------------------------------------------------------
// Search terms organized by Poup category
// Expand this list as needed — each term costs 1 Cosmos query.
// ---------------------------------------------------------------------------

const SEED_TERMS: Record<string, string[]> = {
  cat_alimentos: [
    // Grãos e cereais
    'arroz', 'feijão', 'lentilha', 'grão de bico', 'ervilha', 'milho', 'aveia', 'quinoa', 'granola',
    // Farinhas e básicos
    'farinha de trigo', 'farinha de mandioca', 'fubá', 'amido de milho', 'fermento em pó', 'açúcar', 'sal', 'açúcar mascavo',
    // Massas
    'macarrão', 'espaguete', 'penne', 'lasanha', 'talharim', 'macarrão instantâneo',
    // Óleos e gorduras
    'óleo de soja', 'óleo de girassol', 'azeite de oliva', 'óleo de coco', 'margarina',
    // Molhos e temperos
    'molho de tomate', 'extrato de tomate', 'ketchup', 'maionese', 'mostarda', 'tempero completo',
    'molho shoyu', 'vinagre', 'pimenta', 'colorau', 'orégano',
    // Conservas e enlatados
    'atum enlatado', 'sardinha enlatada', 'milho enlatado', 'palmito', 'azeitona', 'seleta de legumes', 'ervilha enlatada',
    // Laticínios
    'leite integral', 'leite desnatado', 'leite semidesnatado', 'leite condensado', 'creme de leite',
    'queijo mussarela', 'queijo prato', 'requeijão', 'iogurte natural', 'iogurte grego',
    'manteiga com sal', 'manteiga sem sal',
    // Proteínas e frios
    'frango congelado', 'peito de frango', 'coxinha da asa', 'coxa de frango',
    'carne bovina moída', 'acém bovino', 'patinho bovino',
    'linguiça toscana', 'salsicha', 'mortadela', 'presunto', 'bacon fatiado',
    'ovo de galinha',
    // Café e bebidas quentes
    'café torrado moído', 'café solúvel', 'chá preto', 'achocolatado em pó', 'cappuccino',
    // Doces e snacks
    'biscoito recheado', 'bolacha cream cracker', 'bolacha maria', 'cookie', 'wafer',
    'chocolate ao leite', 'barra de chocolate', 'bala', 'chiclete',
    'maionese de frango', 'chips de batata', 'salgadinho', 'pipoca para micro-ondas',
  ],

  cat_bebidas: [
    // Refrigerantes
    'coca-cola', 'pepsi cola', 'guaraná antarctica', 'sprite', 'fanta laranja',
    'refrigerante limão', 'refrigerante zero',
    // Sucos e néctares
    'suco de laranja', 'néctar de laranja', 'suco de uva', 'néctar de uva',
    'suco de goiaba', 'suco de maracujá', 'suco de manga', 'suco de caju',
    'suco de tomate', 'Del Valle', 'suco néctar',
    // Água
    'água mineral sem gás', 'água mineral com gás', 'água de coco',
    // Cervejas
    'cerveja lata', 'cerveja long neck', 'skol lata', 'brahma lata', 'antarctica lata',
    'heineken long neck', 'corona extra', 'budweiser lata', 'stella artois', 'eisenbahn',
    // Vinhos e espumantes
    'vinho tinto seco', 'vinho branco seco', 'vinho rosé', 'espumante',
    // Energéticos e isotônicos
    'red bull', 'monster energy', 'gatorade', 'powerade', 'energético',
    // Leite e bebidas lácteas
    'leite uht integral', 'bebida láctea', 'yakult', 'iogurte para beber',
  ],

  cat_hortifruti: [
    // Frutas
    'banana prata', 'banana nanica', 'maçã fuji', 'laranja pera', 'uva sem semente',
    'mamão formosa', 'abacaxi pérola', 'pera williams', 'manga palmer', 'melancia',
    'limão tahiti', 'morango', 'kiwi', 'melão', 'goiaba',
    // Verduras e legumes
    'tomate salada', 'tomate cereja', 'alface lisa', 'alface crespa', 'rúcula',
    'cenoura', 'cebola', 'batata inglesa', 'alho', 'chuchu', 'abobrinha',
    'brócolis', 'couve', 'espinafre', 'pepino', 'pimentão vermelho', 'pimentão verde',
    'beterraba', 'mandioca', 'batata doce', 'inhame', 'jiló', 'quiabo', 'berinjela',
    // Temperos frescos
    'salsa', 'cebolinha', 'coentro',
  ],

  cat_padaria: [
    // Pães
    'pão de forma branco', 'pão de forma integral', 'pão francês', 'pão de queijo',
    'pão hot dog', 'pão hamburger', 'brioche', 'torrada', 'torrada integral',
    'pão sírio', 'wrap de trigo', 'pão de mel',
    // Bolos e sobremesas
    'mistura para bolo chocolate', 'mistura para bolo baunilha', 'mistura para bolo laranja',
    'bolo de cenoura', 'bolo de milho', 'brownie',
    // Biscoitos tipo padaria
    'biscoito polvilho', 'biscoito de queijo', 'rosquinha',
    // Massas frescas
    'massa de lasanha fresca', 'nhoque de batata',
  ],

  cat_higiene: [
    // Cabelo
    'shampoo anticaspa', 'shampoo hidratante', 'condicionador', 'creme de pentear',
    'máscara capilar', 'shampoo seco', 'leave-in',
    // Pele e corpo
    'sabonete em barra', 'sabonete líquido', 'hidratante corporal', 'protetor solar',
    'gel de banho', 'esfoliante corporal',
    // Higiene bucal
    'creme dental', 'creme dental clareador', 'enxaguante bucal', 'fio dental',
    'escova de dentes',
    // Desodorante
    'desodorante roll-on', 'desodorante aerossol', 'antitranspirante',
    // Feminino
    'absorvente externo', 'absorvente interno', 'protetor diário',
    // Bebê
    'fralda descartável', 'lenço umedecido', 'talco infantil',
    // Masculino
    'aparelho de barbear', 'creme de barbear', 'gel pós-barba',
    // Papel e descartáveis
    'papel higiênico', 'papel toalha', 'guardanapo de papel', 'lenço de papel',
  ],

  cat_limpeza: [
    // Louça e cozinha
    'detergente líquido', 'esponja de louça', 'sabão em pedra', 'lava-louças',
    'desgordurante', 'pano de prato',
    // Roupas
    'sabão em pó', 'sabão líquido roupas', 'amaciante', 'tira-manchas', 'alvejante',
    // Casa
    'desinfetante', 'multiuso spray', 'limpa vidros', 'cera para piso',
    'álcool 70 graus', 'álcool gel', 'água sanitária',
    // Banheiro
    'limpador banheiro', 'desincrostante',
    // Sacos e acessórios
    'saco de lixo', 'rodo', 'vassoura', 'esponja de aço',
  ],
};

// ---------------------------------------------------------------------------
// Cosmos API types
// ---------------------------------------------------------------------------

interface CosmosProduct {
  gtin:        string | number;
  description: string;
  brand?:      { name: string };
  thumbnail?:  string;
  avg_price?:  number | null;
  gpc?:        { code: string; description: string };
  category?:   { id: number; description: string; parent_id: number | null };
}

// Cosmos category id → Poup category_id
// Built from live API responses. Priority: (1) Cosmos ID/parent_id map,
// (2) keyword match on the product description, (3) search-term fallback.
function resolveCategory(
  cosmos: CosmosProduct['category'],
  description: string,
  fallback: string,
): string {
  // Map by Cosmos category ID (most stable)
  const BY_ID: Record<number, string> = {
    // Alimentos
    1: 'cat_alimentos',   // parent: Alimentos/Cereais/Grãos
    3: 'cat_alimentos',   // Arroz
    7: 'cat_alimentos',   // Café
    60: 'cat_alimentos',  // Iogurte
    156: 'cat_alimentos', // Biscoito Salgado
    157: 'cat_higiene',   // Shampoo
    198: 'cat_alimentos', // Doces
    // Bebidas
    65: 'cat_bebidas',    // parent: Bebidas
    205: 'cat_bebidas',   // Refrigerantes
    // Higiene
    507: 'cat_higiene',   // parent: Higiene/Beleza
    // Limpeza
    259: 'cat_limpeza',   // parent: Limpeza
  };

  if (cosmos) {
    if (BY_ID[cosmos.id]) return BY_ID[cosmos.id];
    if (cosmos.parent_id && BY_ID[cosmos.parent_id]) return BY_ID[cosmos.parent_id];
  }

  // Keyword match on description. Order matters: limpeza checked before bebidas
  // so "água sanitária" doesn't get caught by the `água` rule for water drinks.
  const desc = description.toLowerCase();
  if (/\b(detergente|desinfetante|amaciante|alvejante|desincrostante|rodo|vassoura|flanela|limpador|inseticida|raticida|veja|sanit[áa]ria)\b|sab[ãa]o em (barra|p[óo])|sab[ãa]o l[íi]quido|lava[\s-]*roupa|lava[\s-]*lou[çc]|tira[\s-]*mancha|cera (para|de) piso|rolo adesivo|saco de lixo|papel toalha|toalha de papel|guardanapo de papel|papel higi[êe]nico|len[çc]o de papel|[áa]lcool (gel|l[íi]quido|et[íi]lico|70|46)|esponja de (a[çc]o|lou[çc]a)/.test(desc)) return 'cat_limpeza';
  if (/\b(shampoo|sabonete|hidratante|desodorante|antitranspirante|absorvente|talco|condicionador|esfoliante)\b|\bfralda(?!\s+(bovina|su[íi]na|de\s+(boi|porco|vaca)))\b|protetor solar|protetor di[áa]rio|len[çc]o umedecido|creme dental|fio dental|enxaguante bucal|escova de dentes|aparelho de barbear|creme de barbear|gel p[óo]s[\s-]*barba|leave[\s-]*in|m[áa]scara capilar|gel de banho|creme de pentear/.test(desc)) return 'cat_higiene';
  if (/bebida|refrigerante|suco|cerveja|vinho|espumante|energ[ée]tico|isot[ôo]nico|[áa]gua mineral|[áa]gua de coco|gatorade|powerade|red bull|monster|leite uht|bebida l[áa]ctea|yakult/.test(desc)) return 'cat_bebidas';
  if (/(?:^|\s)(banana|ma[çc][ãa]|laranja|uva|mam[ãa]o|abacaxi|pera|manga|melancia|lim[ãa]o|morango|kiwi|mel[ãa]o|goiaba|tomate|alface|r[úu]cula|cenoura|cebola|batata|alho|chuchu|abobrinha|br[óo]colis|couve|espinafre|pepino|piment[ãa]o|beterraba|mandioca|inhame|jil[óo]|quiabo|berinjela|salsa|cebolinha|coentro|fruta|verdura|legume|hortali|tub[ée]rculo)(?:$|\s)/.test(desc)) return 'cat_hortifruti';
  if (/p[ãa]o|bolo|panifica[çc][ãa]o|torrada|biscoito de polvilho|brioche|brownie|nhoque|massa de lasanha fresca/.test(desc)) return 'cat_padaria';

  return fallback;
}

interface CosmosResponse {
  products?: CosmosProduct[];
}

// ---------------------------------------------------------------------------
// Token rotation
// ---------------------------------------------------------------------------

let tokenIndex = 0;
const exhaustedTokens = new Set<string>();

function nextToken(): { token: string; number: number } | null {
  const available = COSMOS_TOKENS.filter(t => !exhaustedTokens.has(t));
  if (available.length === 0) return null;
  const idx = tokenIndex % available.length;
  tokenIndex++;
  return { token: available[idx], number: COSMOS_TOKENS.indexOf(available[idx]) + 1 };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const GROCERY_ACRONYMS = new Set(['UHT', 'PC', 'UN', 'CX', 'LT', 'SC', 'PT']);

function toTitleCase(str: string): string {
  return str
    .split(/\s+/)
    .map((word) => {
      if (GROCERY_ACRONYMS.has(word.toUpperCase())) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }
  if (COSMOS_TOKENS.length === 0) {
    console.error('Missing COSMOS_API_TOKEN');
    process.exit(1);
  }

  let mode: WriteMode;
  try {
    mode = parseWriteMode(process.argv.slice(2));
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
  if (mode.force) {
    console.error('--force is not supported by this script');
    process.exit(1);
  }

  if (!mode.apply) {
    const totalTermsPlanned = Object.values(SEED_TERMS).reduce((n, t) => n + t.length, 0);
    const done = loadCheckpoint().size;
    console.log(`DRY RUN — target ${new URL(SUPABASE_URL).host}`);
    console.log(`  ${totalTermsPlanned} search terms, ${done} already in the checkpoint, ${COSMOS_TOKENS.length} Cosmos token(s) configured.`);
    console.log('  Would insert products whose EAN does not exist yet (existing products untouched), then enrich missing price/image/brand.');
    console.log('  No Cosmos calls, writes or checkpoint changes made. Add --apply to run.');
    return;
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

  // Load GPC→category map from DB once
  const { data: gpcRows, error: gpcError } = await supabase
    .from('cosmos_gpc_map')
    .select('gpc_code, category_id');
  if (gpcError) console.warn('cosmos_gpc_map load failed — using search-term category for all products:', gpcError.message);
  const gpcMap = new Map<string, string>((gpcRows ?? []).map((r) => [r.gpc_code, r.category_id]));

  const processed = loadCheckpoint();
  const totalTerms = Object.values(SEED_TERMS).reduce((n, t) => n + t.length, 0);
  console.log(`Checkpoint: ${processed.size}/${totalTerms} terms already processed — skipping those.`);

  let totalUpserted      = 0;
  let totalSkipped       = 0;
  let totalErrors        = 0;
  let queryCount         = 0;

  const categoryEntries = Object.entries(SEED_TERMS);

  outer:
  for (const [categoryId, terms] of categoryEntries) {
    const remaining = terms.filter((t) => !processed.has(t));
    if (remaining.length === 0) {
      console.log(`\n── Category: ${categoryId} — all ${terms.length} terms already processed, skipping. ──`);
      continue;
    }
    console.log(`\n── Category: ${categoryId} (${remaining.length}/${terms.length} terms remaining) ──`);

    for (const term of remaining) {
      queryCount++;
      let cosmosProducts: CosmosProduct[] = [];
      let tokenNum = 0;
      let termFailed = false;

      retry1: while (true) {
        const next = nextToken();
        if (!next) { console.error('\n  All tokens exhausted. Stopping Phase 1.'); break outer; }
        tokenNum = next.number;
        const token = next.token;

        try {
          const res = await fetch(
            `${COSMOS_BASE}/products?query=${encodeURIComponent(term)}&per_page=${PER_PAGE}`,
            {
              headers: {
                'X-Cosmos-Token': token,
                'User-Agent':     'Cosmos-API-Request',
                'Content-Type':   'application/json',
              },
            }
          );

          if (!res.ok) {
            if (res.status === 429) {
              exhaustedTokens.add(token);
              console.warn(`  [${term}] Token ${tokenNum} exhausted (429) — ${COSMOS_TOKENS.length - exhaustedTokens.size} token(s) remaining`);
              if (exhaustedTokens.size >= COSMOS_TOKENS.length) {
                console.error('\n  All tokens exhausted. Stopping Phase 1.');
                break outer;
              }
              continue retry1;
            }
            console.warn(`  [${term}] Cosmos error ${res.status}`);
            totalErrors++;
            termFailed = true;
            break retry1;
          }

          const data: CosmosProduct[] | CosmosResponse = await res.json();
          cosmosProducts = Array.isArray(data) ? data : (data.products ?? []);
          break retry1;
        } catch (err) {
          console.warn(`  [${term}] Fetch failed:`, err);
          totalErrors++;
          termFailed = true;
          break retry1;
        }
      }

      if (termFailed) { await sleep(DELAY_MS); continue; }

      // Filter out records with no GTIN or description — price is optional
      const valid = cosmosProducts.filter(
        (cp) => cp.gtin && cp.gtin !== 0 && cp.description
      );

      if (valid.length === 0) {
        console.log(`  [${term}] 0 usable results`);
        totalSkipped++;
        processed.add(term);
        saveCheckpoint(processed);
        await sleep(DELAY_MS);
        continue;
      }

      // Phase 1 does NOT write reference_price, brand, or image_url. The /products
      // search endpoint returns these sporadically; upserting nulls would overwrite
      // richer values already set by Phase 2 or OFF enrichment. Phase 2 (/gtins/{ean})
      // is the single source of truth for those fields.
      const rows = valid.map((cp) => ({
        ean:              String(cp.gtin),
        name:             toTitleCase(cp.description),
        category_id:      gpcMap.get(cp.gpc?.code ?? '') ?? resolveCategory(cp.category, cp.description, categoryId),
        cosmos_synced_at: new Date().toISOString(),
      }));

      // ignoreDuplicates: existing EANs are left as they are. An overwriting upsert here
      // replaced the name/category_id of products already in the catalog (scraped ones).
      const { error } = await supabase
        .from('products')
        .upsert(rows, { onConflict: 'ean', ignoreDuplicates: true });

      if (error) {
        console.error(`  [${term}] Upsert error:`, error.message);
        totalErrors++;
      } else {
        console.log(`  [${term}] ✓ ${valid.length} products (token ${tokenNum})`);
        totalUpserted += valid.length;
        processed.add(term);
        saveCheckpoint(processed);
      }

      await sleep(DELAY_MS);
    }
  }

  console.log('\n════════════════════════════════════');
  console.log(`Phase 1 complete`);
  console.log(`  Cosmos queries:    ${queryCount}`);
  console.log(`  Products submitted (new EANs inserted, existing left untouched): ${totalUpserted}`);
  console.log(`  Terms skipped:     ${totalSkipped}`);
  console.log(`  Errors:            ${totalErrors}`);
  console.log('════════════════════════════════════');

  // ---------------------------------------------------------------------------
  // Phase 2: GTIN enrichment — fetch price/image/brand for products missing them
  // ---------------------------------------------------------------------------

  console.log('\n── Phase 2: GTIN enrichment ──');

  // Priority 0: cesta básica staples (the everyday grocery basket) missing price or image
  // Priority 1: products with store_prices entries (app-visible) missing reference_price
  // Priority 2: any product missing reference_price
  // Priority 3: any product missing brand
  // Priority 4: any product missing image_url
  const BATCH = 500;
  const toEnrich: { id: string; ean: string; name: string }[] = [];

  // Brazilian cesta básica staples — prioritize these first since Cosmos
  // token quota is scarce and these are the items every user searches for.
  // Multi-word phrases, not bare nouns — bare terms like "banana", "manteiga",
  // "sal" or "café" collide with flavored/unrelated products (e.g. "Biscoito
  // Recheado Banana", "Bolacha Manteiga") and would burn scarce Cosmos quota
  // on non-staples instead of the actual basic-basket items.
  const CESTA_BASICA_TERMS = [
    'arroz', 'feijão', 'açúcar', 'óleo de soja', 'café torrado moído',
    'café solúvel', 'farinha de trigo', 'farinha de mandioca', 'macarrão',
    'leite integral', 'leite desnatado', 'manteiga com sal', 'manteiga sem sal',
    'margarina', 'ovo de galinha', 'pão francês', 'pão de forma branco',
    'pão de forma integral', 'banana prata', 'banana nanica', 'tomate salada',
    'batata inglesa', 'cebola', 'carne bovina moída', 'acém bovino',
    'patinho bovino', 'peito de frango', 'extrato de tomate', 'molho de tomate',
  ];

  const addCestaBasicaSlot = async () => {
    if (toEnrich.length >= BATCH) return;
    const nameOr = CESTA_BASICA_TERMS.map((t) => `name.ilike.%${t}%`).join(',');
    const { data } = await supabase
      .from('products')
      .select('id, ean, name')
      .not('ean', 'is', null)
      .or(nameOr)
      .or('reference_price.is.null,image_url.is.null')
      .limit(BATCH - toEnrich.length);
    toEnrich.push(...(data ?? []));
  };

  const addSlot = async (filter: Record<string, string | null>, exclude: string[]) => {
    if (toEnrich.length >= BATCH) return;
    let q = supabase
      .from('products')
      .select('id, ean, name')
      .not('ean', 'is', null)
      .limit(BATCH - toEnrich.length);
    for (const [col, val] of Object.entries(filter)) q = q.is(col, val);
    if (exclude.length > 0) q = q.not('id', 'in', `(${exclude.join(',')})`);
    const { data } = await q;
    toEnrich.push(...(data ?? []));
  };

  const addSlotWithJoin = async (joinTable: string, filter: Record<string, string | null>, exclude: string[]) => {
    if (toEnrich.length >= BATCH) return;
    let q = supabase
      .from('products')
      .select(`id, ean, name, ${joinTable}!inner(id)`)
      .not('ean', 'is', null)
      .limit(BATCH - toEnrich.length);
    for (const [col, val] of Object.entries(filter)) q = q.is(col, val);
    if (exclude.length > 0) q = q.not('id', 'in', `(${exclude.join(',')})`);
    // `any`: the select() string above is built from a runtime `joinTable`
    // variable, so supabase-js can't statically parse/type it (its type-level
    // SQL parser only handles literal select strings) — `data`'s inferred
    // type is an unusable ParserError placeholder, not the real row shape.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await q as any as { data: Record<string, unknown>[] | null };
    toEnrich.push(
      ...(data ?? []).map((row) => {
        const rest = { ...row };
        delete rest[joinTable];
        return rest as { id: string; ean: string; name: string };
      }),
    );
  };

  await addCestaBasicaSlot();
  const seenAfterP0 = toEnrich.map(p => p.id);
  await addSlotWithJoin('store_prices', { reference_price: null }, seenAfterP0);
  const seenAfterP1 = toEnrich.map(p => p.id);
  await addSlot({ reference_price: null }, seenAfterP1);
  const seenAfterP2 = toEnrich.map(p => p.id);
  await addSlot({ brand: null }, seenAfterP2);
  const seenAfterP3 = toEnrich.map(p => p.id);
  await addSlot({ image_url: null }, seenAfterP3);

  const cestaBasicaCount = seenAfterP0.length;
  const withStorePricesCount = seenAfterP1.length - cestaBasicaCount;

  if (toEnrich.length === 0) {
    console.log('  Nothing to enrich (all products already have price, image, and brand).');
  } else {
    console.log(`  ${toEnrich.length} products to enrich via /gtins/{ean} (${cestaBasicaCount} cesta básica, ${withStorePricesCount} with store prices, remainder general backlog)`);
    let enriched = 0;
    let enrichErrors = 0;

    phase2:
    for (const product of toEnrich) {
      let tokenNum = 0;

      retry2: while (true) {
        const next = nextToken();
        if (!next) { console.error('  All tokens exhausted. Stopping enrichment.'); break phase2; }
        tokenNum = next.number;
        const token = next.token;

        try {
          const res = await fetch(
            `${COSMOS_BASE}/gtins/${product.ean}`,
            {
              headers: {
                'X-Cosmos-Token': token,
                'User-Agent':     'Cosmos-API-Request',
                'Content-Type':   'application/json',
              },
            }
          );

          if (!res.ok) {
            if (res.status === 429) {
              exhaustedTokens.add(token);
              console.warn(`  [${product.name}] Token ${tokenNum} exhausted — ${COSMOS_TOKENS.length - exhaustedTokens.size} token(s) remaining`);
              if (exhaustedTokens.size >= COSMOS_TOKENS.length) {
                console.error('  All tokens exhausted. Stopping enrichment.');
                break phase2;
              }
              continue retry2;
            }
            enrichErrors++;
            break retry2;
          }

          const cp: CosmosProduct & { price?: string } = await res.json();

          // Parse price — /gtins returns avg_price as number and price as "R$ X,XX" string
          const avgPrice = cp.avg_price && cp.avg_price > 0 ? cp.avg_price : null;

          const updates: Record<string, unknown> = { cosmos_synced_at: new Date().toISOString() };
          if (avgPrice)        updates.reference_price = avgPrice;
          if (cp.thumbnail)    updates.image_url = cp.thumbnail;
          if (cp.brand?.name)  updates.brand = cp.brand.name;

          const { error } = await supabase
            .from('products')
            .update(updates)
            .eq('id', product.id);

          if (error) {
            console.error(`  [${product.ean}] Update error:`, error.message);
            enrichErrors++;
          } else {
            const got = [avgPrice && `price: R$${avgPrice}`, cp.thumbnail && 'image', cp.brand?.name && `brand: ${cp.brand.name}`].filter(Boolean).join(', ');
            console.log(`  [${product.name}] ✓ ${got || 'no new data'} (token ${tokenNum})`);
            enriched++;
          }
          break retry2;
        } catch (err) {
          console.warn(`  [${product.ean}] Fetch failed:`, err);
          enrichErrors++;
          break retry2;
        }
      }

      await sleep(DELAY_MS);
    }

    console.log('\n════════════════════════════════════');
    console.log(`Phase 2 complete`);
    console.log(`  Products enriched: ${enriched}`);
    console.log(`  Errors:            ${enrichErrors}`);
    console.log('════════════════════════════════════');
  }

  // ---------------------------------------------------------------------------
  // Coverage summary
  // ---------------------------------------------------------------------------
  const { count: total }      = await supabase.from('products').select('*', { count: 'exact', head: true });
  const { count: withPrice }  = await supabase.from('products').select('*', { count: 'exact', head: true }).not('reference_price', 'is', null);
  const { count: withImage }  = await supabase.from('products').select('*', { count: 'exact', head: true }).not('image_url', 'is', null);
  const { count: withBrand }  = await supabase.from('products').select('*', { count: 'exact', head: true }).not('brand', 'is', null);
  const pct = (n: number | null) => total ? `${Math.round((n ?? 0) / total * 100)}%` : '—';

  console.log('\n════════════════════════════════════');
  console.log('Coverage summary');
  console.log(`  Total products: ${total}`);
  console.log(`  Price:  ${withPrice} / ${total} (${pct(withPrice)})`);
  console.log(`  Image:  ${withImage} / ${total} (${pct(withImage)})`);
  console.log(`  Brand:  ${withBrand} / ${total} (${pct(withBrand)})`);
  console.log('════════════════════════════════════');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
