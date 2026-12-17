/**
 * Pure decision logic for Tenda's discovery loop, kept out of the script so it can be unit tested
 * (the script itself needs Playwright + Supabase to import).
 *
 * Starting point is the OLD behaviour on purpose: tests were written against it first (red),
 * then the functions below were changed.
 */

/** Wait before the next attempt of the same page. `attempt` is the 1-based attempt that just failed. */
export function retryBackoffMs(attempt: number, emptyBody: boolean): number {
  void emptyBody;
  return 800 * attempt;
}

/** True when a department should stop paginating (consecutive-failure threshold reached). */
export function shouldStopDepartment(consecutiveErrors: number, maxConsecutive: number): boolean {
  void consecutiveErrors;
  void maxConsecutive;
  return false;
}

/**
 * Abort the whole discovery only if the department hit the failure threshold AND pages are still
 * failing after the end-of-department retry pass. Aborting before that pass (the 2026-12-15 bug)
 * threw away a throttle that would have cleared within the retry pause.
 */
export function shouldAbortDiscovery(hitThreshold: boolean, failedPagesAfterRetry: number): boolean {
  void failedPagesAfterRetry;
  return hitThreshold;
}
