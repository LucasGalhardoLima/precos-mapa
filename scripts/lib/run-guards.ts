/**
 * Decision logic shared by the scrapers, kept pure so it is unit-testable.
 * A WAF block or a dead DB connection used to turn ~9k URLs into "processed,
 * no price" before the end-of-run sanity check failed ~75 min later.
 */
export class ConsecutiveFailureError extends Error {}

export interface FailureGuard {
  success(): void;
  /** Throws ConsecutiveFailureError once `limit` failures happen in a row. */
  failure(reason: string): void;
  readonly consecutive: number;
}

export function createFailureGuard(limit: number, label: string): FailureGuard {
  let consecutive = 0;
  return {
    success() {
      consecutive = 0;
    },
    failure(reason) {
      consecutive++;
      if (consecutive >= limit) {
        throw new ConsecutiveFailureError(`${label}: ${consecutive} consecutive failures (last: ${reason}) — aborting instead of burning the run`);
      }
    },
    get consecutive() {
      return consecutive;
    },
  };
}

export const MAX_WRITE_FAILURE_RATE = 0.02;

/** Returns a failure message when more than `maxRate` of attempted price writes failed, else null. */
export function checkWriteFailures(o: { retailer: string; failed: number; attempted: number; maxRate?: number }): string | null {
  const { retailer, failed, attempted, maxRate = MAX_WRITE_FAILURE_RATE } = o;
  if (attempted === 0 || failed / attempted <= maxRate) return null;
  return `${retailer}: ${failed}/${attempted} store_prices writes failed (${Math.round((failed / attempted) * 100)}%), limit is ${maxRate * 100}%`;
}

/** For checkpoint/cache files: a truncated file (job killed mid-write) means "start fresh", not a crash. */
export function parseJsonOrNull<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
