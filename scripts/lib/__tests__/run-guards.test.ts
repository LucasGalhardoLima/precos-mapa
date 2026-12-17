import { describe, it, expect } from 'vitest';
import { checkWriteFailures, ConsecutiveFailureError, createFailureGuard, parseJsonOrNull } from '../run-guards';

describe('createFailureGuard', () => {
  it('throws when the Nth failure in a row happens, naming the reason', () => {
    const g = createFailureGuard(3, 'savegnago');
    g.failure('a');
    g.failure('b');
    expect(() => g.failure('HTTP 429')).toThrow(ConsecutiveFailureError);
    expect(g.consecutive).toBe(3);
  });

  it('includes the label and reason in the message', () => {
    const g = createFailureGuard(1, 'savegnago writes');
    expect(() => g.failure('db closed')).toThrow(/savegnago writes.*db closed/);
  });

  it('a success resets the streak', () => {
    const g = createFailureGuard(3, 'x');
    g.failure('a');
    g.failure('b');
    g.success();
    g.failure('c');
    g.failure('d');
    expect(g.consecutive).toBe(2);
  });
});

describe('checkWriteFailures', () => {
  it('is quiet when nothing was attempted', () => {
    expect(checkWriteFailures({ retailer: 'r', failed: 0, attempted: 0 })).toBeNull();
  });
  it('tolerates up to 2% of rows', () => {
    expect(checkWriteFailures({ retailer: 'r', failed: 2, attempted: 100 })).toBeNull();
  });
  it('fails above 2%, naming the retailer and the counts', () => {
    const msg = checkWriteFailures({ retailer: 'savegnago', failed: 3, attempted: 100 });
    expect(msg).toMatch(/savegnago/);
    expect(msg).toMatch(/3\/100/);
  });
});

describe('parseJsonOrNull', () => {
  it('parses valid JSON', () => {
    expect(parseJsonOrNull<{ a: number }>('{"a":1}')).toEqual({ a: 1 });
  });
  it('returns null for a truncated file instead of throwing', () => {
    expect(parseJsonOrNull('{"processedUrls":["a","b')).toBeNull();
  });
});
