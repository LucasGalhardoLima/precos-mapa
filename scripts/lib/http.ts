export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** fetch() with an AbortController timeout. Headers are passed in whole: each scraper owns its User-Agent/Cookie/Accept. */
export async function fetchWithTimeout(
  url: string,
  headers: Record<string, string>,
  timeoutMs = 20000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { headers, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// ─── Retry with backoff ───

/** 429 (rate limit) and 5xx are transient. A WAF 403 is not: waiting does not unblock it. */
export function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

export function backoffDelayMs(attempt: number, baseMs = 1500): number {
  return baseMs * (attempt + 1);
}

export interface BackoffOptions {
  tries?: number;
  timeoutMs?: number;
  baseDelayMs?: number;
  fetchImpl?: (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;
  sleepImpl?: (ms: number) => Promise<void>;
}

/**
 * fetch() that retries network errors, 429 and 5xx with linear backoff. When
 * the retries run out on a status it returns that last response (the caller
 * classifies it); when they run out on a network error it throws that error.
 */
export async function fetchWithBackoff(url: string, headers: Record<string, string>, opts: BackoffOptions = {}): Promise<Response> {
  const { tries = 5, timeoutMs = 20000, baseDelayMs = 1500, fetchImpl = fetch, sleepImpl = sleep } = opts;
  let lastErr: unknown;
  let lastRes: Response | null = null;
  for (let attempt = 0; attempt < tries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, { headers, signal: controller.signal });
      clearTimeout(timer);
      if (!isRetryableStatus(res.status)) return res;
      lastRes = res;
      lastErr = undefined;
      if (attempt < tries - 1) {
        const wait = backoffDelayMs(attempt, baseDelayMs);
        console.warn(`  [${res.status}] ${url} — retrying in ${wait}ms`);
        await sleepImpl(wait);
      }
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      lastRes = null;
      if (attempt < tries - 1) await sleepImpl(backoffDelayMs(attempt, 1000));
    }
  }
  if (lastRes) return lastRes;
  throw lastErr instanceof Error ? lastErr : new Error(`fetchWithBackoff exhausted for ${url}`);
}
