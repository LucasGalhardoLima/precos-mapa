import { SupabaseClient } from "@supabase/supabase-js";
import { parseProductSize } from "./parse-product-size";

// `unidades?` must precede `un` in the alternation — "Unidades" would
// otherwise satisfy the shorter `un` branch up to the `\b` check, which
// fails mid-word and forces a backtrack; listing the longer form first
// avoids relying on that. Without it, pack-count phrasing ("Bandeja C/20
// Unidades", "com 10 unidades") extracted no size token at all, so
// different-count products could pass the size-compatibility check as
// merge candidates — see the Jaú Serve trial run that mismatched a 10-egg
// and a 20-egg carton this way.
const SIZE_REGEX = /(\d+(?:[.,]\d+)?)\s*(ml|l|g|kg|unidades?|un|pct|pack|dz|cx|bd)\b/i;

/** Extract normalized size token: "350ml", "2l", "5kg", etc. */
export function extractSize(name: string): string | null {
  const m = name.match(SIZE_REGEX);
  if (!m) return null;
  return (m[1] + m[2]).toLowerCase();
}

function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// Checked against the item's FIRST word only — "Suco de Laranja" or "Molho
// de Tomate" contain a produce word but aren't produce themselves; a raw
// produce item is named starting with the produce word ("Maçã Fuji",
// "Batata Inglesa Kg"), a prepared/processed one isn't.
const PRODUCE_FIRST_WORDS = new Set([
  // frutas
  "maca", "macas", "banana", "bananas", "laranja", "laranjas", "mamao", "mamoes",
  "melancia", "melancias", "melao", "meloes", "uva", "uvas", "morango", "morangos",
  "abacaxi", "abacaxis", "manga", "mangas", "pera", "peras", "pessego", "pessegos",
  "ameixa", "ameixas", "kiwi", "kiwis", "limao", "limoes", "tangerina", "tangerinas",
  "mexerica", "mexericas", "abacate", "abacates", "goiaba", "goiabas", "caqui", "caquis",
  "coco", "cocos", "maracuja", "maracujas", "carambola", "carambolas", "jaca", "jacas",
  "graviola", "graviolas", "acerola", "acerolas", "framboesa", "framboesas", "amora", "amoras",
  "cereja", "cerejas", "figo", "figos", "roma", "romas", "tamarindo", "tamarindos",
  "pitanga", "pitangas", "jabuticaba", "jabuticabas", "nectarina", "nectarinas",
  // legumes e verduras
  "batata", "batatas", "cebola", "cebolas", "tomate", "tomates", "cenoura", "cenouras",
  "alface", "alfaces", "couve", "couves", "repolho", "repolhos", "brocolis",
  "abobrinha", "abobrinhas", "abobora", "aboboras", "chuchu", "chuchus",
  "pepino", "pepinos", "pimentao", "pimentoes", "berinjela", "berinjelas", "vagem", "vagens",
  "quiabo", "quiabos", "beterraba", "beterrabas", "rabanete", "rabanetes", "espinafre",
  "agriao", "rucula", "salsa", "cebolinha", "cebolinhas", "coentro", "alho",
  "aipo", "nabo", "nabos", "inhame", "inhames", "mandioca", "mandiocas", "mandioquinha",
  "mandioquinhas", "milho", "milhos", "ervilha", "ervilhas", "broto", "brotos",
]);

/**
 * Whole-word first-token heuristic for common Brazilian hortifruti items —
 * scoped narrowly (fruits/vegetables only) because that's where genuine
 * flavor-variant risk (the failure mode migrations 064/066/067 fixed for
 * wine/pizza) doesn't really apply: an apple is an apple, price-relevant
 * variation is basically just weight/pack size, already handled separately
 * by extractSize's own size-compatibility check.
 */
export function looksLikeProduce(name: string): boolean {
  const firstWord = stripAccents(name.trim().toLowerCase()).split(/\s+/)[0] ?? "";
  return PRODUCE_FIRST_WORDS.has(firstWord);
}

/**
 * Reject a match only when both brands are non-null and clearly differ.
 * Returns true (compatible) when either side is missing — the matcher's
 * composite confidence already de-weights null/null and null/non-null cases.
 */
export function isBrandCompatible(
  queryBrand: string | null | undefined,
  candidateBrand: string | null | undefined,
): boolean {
  if (!queryBrand || !candidateBrand) return true;
  return queryBrand.trim().toLowerCase() === candidateBrand.trim().toLowerCase();
}

/**
 * Reject a match only when both EANs are non-null and differ. Unlike brand
 * (which the composite confidence already soft-weights), a differing real
 * EAN is a hard signal these are different physical products no matter how
 * similar the names are — e.g. two wine flavors from the same brand+size
 * family. See migration 064 for the data loss this gap caused.
 */
export function isEanCompatible(
  queryEan: string | null | undefined,
  candidateEan: string | null | undefined,
): boolean {
  if (!queryEan || !candidateEan) return true;
  return queryEan.trim() === candidateEan.trim();
}

export interface FindOrCreateInput {
  name: string;
  categoryId?: string;
  brand?: string;
  ean?: string;
  referencePrice: number;
  /**
   * When true and this item has no EAN, only reuse an existing product on
   * an exact (normalized) name match — never on fuzzy similarity alone.
   * For scraper callers, which write straight to the DB with no human
   * review: two genuinely different unbranded/no-EAN items (e.g. deli
   * items sold under a near-identical name template, differing only by
   * flavor) can clear the fuzzy threshold easily once brand and size both
   * match. See migration 067 for the pizza-flavor incident this fixes.
   * Left off for PDF-import-family callers, which need fuzzy tolerance for
   * OCR/receipt phrasing variance and already have a lower-stakes safety
   * net (confidence-based flagging for manual review).
   */
  strictNoEanMatch?: boolean;
}

export interface FindOrCreateResult {
  id: string;
  matched: boolean;
  confidence: number;
  isNew: boolean;
}

export async function findOrCreateProduct(
  supabase: SupabaseClient,
  input: FindOrCreateInput,
): Promise<FindOrCreateResult> {
  const normalizedName = input.name.trim().replace(/\s+/g, " ");
  const inputSize = extractSize(normalizedName);
  const isProduce = !input.ean && (input.categoryId === "cat_hortifruti" || looksLikeProduce(normalizedName));

  // 0. Hortifrúti items without an EAN: retailers spell the same generic
  // item differently ("Maçã Fuji" / "Maca Fuji" / "Maçã Fuji Unidade") in
  // ways match_product_for_upsert's trigram similarity() never bridges —
  // confirmed live that querying "Maçã Fuji" doesn't even return "Maca
  // Fuji" as a fuzzy candidate, so no amount of loosening the comparison
  // below would help; the candidate never arrives there. This calls a
  // dedicated accent-insensitive exact-match RPC instead (see migrations
  // 069/070) — gated the same as strictNoEanMatch below, so it only runs
  // for scraper callers, not PDF-import.
  if (input.strictNoEanMatch && isProduce) {
    const { data: produceMatches } = await supabase.rpc("find_produce_exact_match", {
      query_name: normalizedName,
    });
    for (const match of produceMatches ?? []) {
      if (!isBrandCompatible(input.brand, match.brand)) continue;
      return { id: match.id, matched: true, confidence: 0.9, isNew: false };
    }
  }

  // 1. Query candidates with brand/category/size scoring
  const { data: candidates } = await supabase.rpc("match_product_for_upsert", {
    query: normalizedName,
    query_brand: input.brand ?? null,
    query_category_id: input.categoryId ?? null,
    query_size_token: inputSize,
  });

  // 2. Pick first size-compatible, brand-compatible match
  for (const match of candidates ?? []) {
    if (match.match_type === "synonym") {
      return { id: match.id, matched: true, confidence: 1.0, isNew: false };
    }
    if (!isBrandCompatible(input.brand, match.brand)) {
      continue;
    }
    if (!isEanCompatible(input.ean, match.ean)) {
      continue;
    }
    if (input.strictNoEanMatch && !input.ean) {
      const candidateNormalized = match.name.trim().replace(/\s+/g, " ").toLowerCase();
      if (candidateNormalized !== normalizedName.toLowerCase()) {
        continue;
      }
    }
    const matchSize = extractSize(match.name);
    const sizesCompatible = !inputSize || !matchSize || inputSize === matchSize;
    if (sizesCompatible) {
      return {
        id: match.id,
        matched: true,
        confidence: match.confidence ?? match.match_score,
        isNew: false,
      };
    }
  }

  // 3. No match — create new product
  const size = parseProductSize(normalizedName);
  const { data, error } = await supabase
    .from("products")
    .insert({
      name: normalizedName,
      category_id: input.categoryId ?? (isProduce ? "cat_hortifruti" : "cat_alimentos"),
      brand: input.brand ?? null,
      reference_price: input.referencePrice,
      ...(size ? { size_value: size.value, size_unit: size.unit } : {}),
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      // Concurrent worker created the same product — re-fetch the winner
      const { data: existing } = await supabase
        .from("products")
        .select("id")
        .eq("name", normalizedName)
        .maybeSingle();
      if (existing) return { id: existing.id, matched: true, confidence: 0.95, isNew: false };
    }
    throw new Error(`Erro ao criar produto: ${error.message}`);
  }
  if (!data) throw new Error("Erro ao criar produto: desconhecido");

  return { id: data.id, matched: false, confidence: 1.0, isNew: true };
}
