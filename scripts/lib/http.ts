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
