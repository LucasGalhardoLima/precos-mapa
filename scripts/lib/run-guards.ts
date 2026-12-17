// Stub — behavior lands with the implementation commit.
export class ConsecutiveFailureError extends Error {}

export interface FailureGuard {
  success(): void;
  failure(reason: string): void;
  readonly consecutive: number;
}

export function createFailureGuard(_limit: number, _label: string): FailureGuard {
  return { success() {}, failure() {}, consecutive: 0 };
}

export function checkWriteFailures(_o: { retailer: string; failed: number; attempted: number; maxRate?: number }): string | null {
  return null;
}

export function parseJsonOrNull<T>(raw: string): T | null {
  return JSON.parse(raw) as T;
}
