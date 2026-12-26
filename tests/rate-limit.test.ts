import { afterEach, describe, expect, it } from 'vitest';
import { checkRateLimit, clientIp } from '../lib/rate-limit';

afterEach(() => {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
});

describe('clientIp', () => {
  it('usa la primera IP de x-forwarded-for', () => {
    const request = new Request('https://example.com', {
      headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' },
    });
    expect(clientIp(request)).toBe('203.0.113.7');
  });

  it('cae a x-real-ip', () => {
    const request = new Request('https://example.com', {
      headers: { 'x-real-ip': '198.51.100.9' },
    });
    expect(clientIp(request)).toBe('198.51.100.9');
  });
});

describe('checkRateLimit (memoria)', () => {
  it('permite hasta el límite y luego bloquea', async () => {
    const key = `test-${Date.now()}-${Math.random()}`;
    const options = { limit: 3, windowMs: 60_000 };

    const first = await checkRateLimit(key, options);
    expect(first.success).toBe(true);
    expect(first.backend).toBe('memory');
    expect(first.remaining).toBe(2);

    await checkRateLimit(key, options);
    const third = await checkRateLimit(key, options);
    expect(third.success).toBe(true);
    expect(third.remaining).toBe(0);

    const fourth = await checkRateLimit(key, options);
    expect(fourth.success).toBe(false);
  });

  it('claves distintas no se mezclan', async () => {
    const options = { limit: 1, windowMs: 60_000 };
    const a = await checkRateLimit(`a-${Math.random()}`, options);
    const b = await checkRateLimit(`b-${Math.random()}`, options);
    expect(a.success).toBe(true);
    expect(b.success).toBe(true);
  });
});
