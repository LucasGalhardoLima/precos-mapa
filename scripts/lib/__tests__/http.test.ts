import { describe, it, expect, vi } from 'vitest';
import { backoffDelayMs, fetchWithBackoff, isRetryableStatus } from '../http';

const res = (status: number) => new Response('x', { status });

describe('isRetryableStatus', () => {
  it('retries rate limits and server errors', () => {
    for (const s of [429, 500, 502, 503, 504]) expect(isRetryableStatus(s), String(s)).toBe(true);
  });
  it('does not retry success, client errors or a WAF 403 (waiting will not unblock it)', () => {
    for (const s of [200, 206, 400, 403, 404]) expect(isRetryableStatus(s), String(s)).toBe(false);
  });
});

describe('backoffDelayMs', () => {
  it('grows linearly with the attempt', () => {
    expect(backoffDelayMs(0)).toBe(1500);
    expect(backoffDelayMs(2)).toBe(4500);
    expect(backoffDelayMs(1, 100)).toBe(200);
  });
});

describe('fetchWithBackoff', () => {
  const sleepImpl = () => vi.fn(async () => {});

  it('retries a 503 and returns the later success', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(res(503)).mockResolvedValueOnce(res(200));
    const sleep = sleepImpl();
    const out = await fetchWithBackoff('u', {}, { fetchImpl, sleepImpl: sleep });
    expect(out.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(1500);
  });

  it('retries a 429', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(res(429)).mockResolvedValueOnce(res(200));
    const out = await fetchWithBackoff('u', {}, { fetchImpl, sleepImpl: sleepImpl() });
    expect(out.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('does not retry a 404', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(res(404));
    const out = await fetchWithBackoff('u', {}, { fetchImpl, sleepImpl: sleepImpl() });
    expect(out.status).toBe(404);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('hands back the last response when retries run out, so the caller can classify it', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(res(503));
    const out = await fetchWithBackoff('u', {}, { fetchImpl, sleepImpl: sleepImpl(), tries: 3 });
    expect(out.status).toBe(503);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('retries a network error and recovers', async () => {
    const fetchImpl = vi.fn().mockRejectedValueOnce(new Error('ECONNRESET')).mockResolvedValueOnce(res(200));
    const out = await fetchWithBackoff('u', {}, { fetchImpl, sleepImpl: sleepImpl() });
    expect(out.status).toBe(200);
  });

  it('throws the last network error when every try fails', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('ECONNRESET'));
    await expect(fetchWithBackoff('u', {}, { fetchImpl, sleepImpl: sleepImpl(), tries: 2 })).rejects.toThrow('ECONNRESET');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
