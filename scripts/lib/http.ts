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

// ─── Retry with backoff (stub — behavior lands with the implementation commit) ───

export function isRetryableStatus(_status: number): boolean {
  return false;
}

export function backoffDelayMs(_attempt: number, _baseMs = 1500): number {
  return 0;
}

export interface BackoffOptions {
  tries?: number;
  timeoutMs?: number;
  baseDelayMs?: number;
  fetchImpl?: (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;
  sleepImpl?: (ms: number) => Promise<void>;
}

export async function fetchWithBackoff(url: string, headers: Record<string, string>, opts: BackoffOptions = {}): Promise<Response> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  return fetchImpl(url, { headers, signal: new AbortController().signal });
}
