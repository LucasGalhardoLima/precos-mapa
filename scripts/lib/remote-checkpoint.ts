/**
 * Scraper checkpoint persistence. A CI runner's disk is lost when the job ends, so
 * checkpoints are stored in the Supabase table `scraper_checkpoints` (service role only)
 * and a re-run of the same day's job can resume. Without Supabase env vars (local dev)
 * it falls back to a local JSON file, exactly the previous behaviour.
 *
 * Remote state older than `maxAgeMs` is ignored: a new day must never be served
 * yesterday's prices. A remote failure never aborts a scrape — load returns null
 * (start fresh) and save/clear log a warning.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';

const TABLE = 'scraper_checkpoints';
export const DEFAULT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export interface CheckpointOptions {
  /** Local file used when Supabase env vars are missing. */
  localFile: string;
  /** Remote state older than this is treated as absent. Defaults to 24h. */
  maxAgeMs?: number;
}

/** True when the state was written too long ago (or its timestamp is unusable) to be trusted. */
export function isStale(updatedAt: string | null | undefined, now: number = Date.now(), maxAgeMs: number = DEFAULT_MAX_AGE_MS): boolean {
  if (!updatedAt) return true;
  const t = Date.parse(updatedAt);
  if (Number.isNaN(t)) return true;
  return now - t >= maxAgeMs;
}

let cached: SupabaseClient | null | undefined;
function remote(): SupabaseClient | null {
  if (cached !== undefined) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  cached = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  return cached;
}

export async function load<T>(key: string, opts: CheckpointOptions): Promise<T | null> {
  const db = remote();
  if (!db) {
    if (!existsSync(opts.localFile)) return null;
    try {
      return JSON.parse(readFileSync(opts.localFile, 'utf-8')) as T;
    } catch {
      return null;
    }
  }
  const { data, error } = await db.from(TABLE).select('payload, updated_at').eq('key', key).maybeSingle();
  if (error) {
    console.warn(`[checkpoint] load "${key}" failed, starting fresh: ${error.message}`);
    return null;
  }
  if (!data) return null;
  if (isStale(data.updated_at, Date.now(), opts.maxAgeMs)) {
    console.log(`[checkpoint] "${key}" is stale (updated ${data.updated_at}), ignoring.`);
    return null;
  }
  return data.payload as T;
}

export async function save(key: string, json: unknown, opts: CheckpointOptions): Promise<void> {
  const db = remote();
  if (!db) {
    writeFileSync(opts.localFile, JSON.stringify(json));
    return;
  }
  const { error } = await db.from(TABLE).upsert({ key, payload: json, updated_at: new Date().toISOString() });
  if (error) console.warn(`[checkpoint] save "${key}" failed (scrape continues, resume may lose progress): ${error.message}`);
}

export async function clear(key: string, opts: CheckpointOptions): Promise<void> {
  const db = remote();
  if (!db) {
    if (existsSync(opts.localFile)) unlinkSync(opts.localFile);
    return;
  }
  const { error } = await db.from(TABLE).delete().eq('key', key);
  if (error) console.warn(`[checkpoint] clear "${key}" failed: ${error.message}`);
}
