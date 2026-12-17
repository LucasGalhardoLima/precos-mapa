/**
 * Pure decision logic for Tenda's discovery loop, kept out of the script so it can be unit tested
 * (the script itself needs Playwright + Supabase to import).
 */

const EMPTY_BODY_BACKOFF_MS = [5_000, 15_000, 30_000];

/**
 * Wait before the next attempt of the same page. `attempt` is the 1-based attempt that just failed.
 * An empty HTTP 200 body is the throttle signature (2026-12-08/09/15) and clears in tens of seconds,
 * so it gets a much longer wait than the ~1s used for ordinary timeouts/5xx.
 */
export function retryBackoffMs(attempt: number, emptyBody: boolean): number {
  if (!emptyBody) return 800 * attempt;
  return EMPTY_BODY_BACKOFF_MS[Math.min(attempt, EMPTY_BODY_BACKOFF_MS.length) - 1];
}

/** True when a department should stop paginating (consecutive-failure threshold reached). */
export function shouldStopDepartment(consecutiveErrors: number, maxConsecutive: number): boolean {
  return consecutiveErrors >= maxConsecutive;
}

/**
 * Abort the whole discovery only if the department hit the failure threshold AND pages are still
 * failing after the end-of-department retry pass. Aborting before that pass (the 2026-12-15 bug)
 * threw away a throttle that would have cleared within the retry pause.
 */
export function shouldAbortDiscovery(hitThreshold: boolean, failedPagesAfterRetry: number): boolean {
  return hitThreshold && failedPagesAfterRetry > 0;
}
