import { describe, it, expect } from 'vitest';
import { isStale } from '../remote-checkpoint';

const NOW = Date.parse('2026-12-10T12:00:00Z');
const H = 3600_000;

describe('isStale', () => {
  it('accepts state from 1h ago', () => {
    expect(isStale(new Date(NOW - H).toISOString(), NOW)).toBe(false);
  });
  it('rejects state 24h old or older (a new day never serves yesterday)', () => {
    expect(isStale(new Date(NOW - 24 * H).toISOString(), NOW)).toBe(true);
    expect(isStale(new Date(NOW - 30 * H).toISOString(), NOW)).toBe(true);
  });
  it('honours a custom max age', () => {
    expect(isStale(new Date(NOW - 13 * H).toISOString(), NOW, 12 * H)).toBe(true);
  });
  it('treats missing or unparseable timestamps as stale', () => {
    expect(isStale(null, NOW)).toBe(true);
    expect(isStale('garbage', NOW)).toBe(true);
  });
});
