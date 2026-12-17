import { describe, it, expect } from 'vitest';
import { retryBackoffMs, shouldAbortDiscovery, shouldStopDepartment } from '../tenda-discovery-policy';

describe('retryBackoffMs', () => {
  it('keeps the short backoff for ordinary failures', () => {
    expect(retryBackoffMs(1, false)).toBe(800);
    expect(retryBackoffMs(2, false)).toBe(1600);
  });
  it('uses 5s/15s/30s for empty-200 responses (a throttle that clears in ~30s)', () => {
    expect(retryBackoffMs(1, true)).toBe(5_000);
    expect(retryBackoffMs(2, true)).toBe(15_000);
    expect(retryBackoffMs(3, true)).toBe(30_000);
    expect(retryBackoffMs(9, true)).toBe(30_000);
  });
});

describe('shouldStopDepartment', () => {
  it('stops paginating once the consecutive-error threshold is reached', () => {
    expect(shouldStopDepartment(4, 5)).toBe(false);
    expect(shouldStopDepartment(5, 5)).toBe(true);
  });
});

describe('shouldAbortDiscovery', () => {
  it('does not abort when the retry pass recovered every page', () => {
    expect(shouldAbortDiscovery(true, 0)).toBe(false);
  });
  it('aborts when the threshold was hit and pages still fail after the retry pass', () => {
    expect(shouldAbortDiscovery(true, 3)).toBe(true);
  });
  it('does not abort a department that never hit the threshold', () => {
    expect(shouldAbortDiscovery(false, 2)).toBe(false);
  });
});
