import { afterEach, describe, expect, it, vi } from 'vitest';
import { authConfig } from './config.js';
import { createDatabase } from './db.js';
import { createApp } from './app.js';
import { HttpMailAdapter, TerminalMailAdapter, cookieOptions } from './services/auth.js';

const keys = ['NODE_ENV', 'APP_ORIGIN', 'EMAIL_API_URL', 'EMAIL_API_KEY', 'EMAIL_FROM', 'INITIAL_WALLET_DC', 'OVL_INITIAL_DC_OWNER_CONFIRMATION', 'OVL_DB_ENVIRONMENT', 'PRODUCTION_DATABASE_URL', 'OVL_PRODUCTION_DB_FINGERPRINT', 'OVL_DEVELOPMENT_DB_FINGERPRINT'] as const;
const original = Object.fromEntries(keys.map(key => [key, process.env[key]]));
afterEach(() => {
  for (const key of keys) {
    const value = original[key];
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  vi.unstubAllGlobals();
});

describe('Production authentication configuration', () => {
  it('fails closed for missing HTTPS origin or mail delivery', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.APP_ORIGIN;
    expect(() => authConfig()).toThrow(/APP_ORIGIN/);
    process.env.APP_ORIGIN = 'http://shop.example.test';
    expect(() => authConfig()).toThrow(/APP_ORIGIN/);
    process.env.APP_ORIGIN = 'https://shop.example.test';
    delete process.env.EMAIL_API_URL;
    expect(() => authConfig()).toThrow(/email delivery/);
  });

  it('rejects missing or placeholder Production database targets before opening a connection', () => {
    process.env.NODE_ENV = 'production';
    process.env.OVL_DB_ENVIRONMENT = 'production';
    delete process.env.PRODUCTION_DATABASE_URL;
    expect(() => createDatabase()).toThrow(/PRODUCTION_DATABASE_URL/);
    process.env.PRODUCTION_DATABASE_URL = 'postgresql://postgres.PROJECT-REF:YOUR-PASSWORD@POOLER-HOST.supabase.com:5432/postgres';
    expect(() => createDatabase()).toThrow(/dedicated Supabase/);
  });

  it('permits remote hosted requests only with explicit production config and keeps origin/cookies strict', async () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_ORIGIN = 'https://shop.example.test';
    process.env.EMAIL_API_URL = 'https://mail.example.test/send';
    process.env.EMAIL_API_KEY = 'test-only';
    process.env.EMAIL_FROM = 'hello@example.test';
    process.env.INITIAL_WALLET_DC = '9000';
    expect(() => authConfig()).toThrow(/10000/);
    process.env.INITIAL_WALLET_DC = '10000';
    delete process.env.OVL_INITIAL_DC_OWNER_CONFIRMATION;
    expect(() => authConfig()).toThrow(/owner confirmation/);
    process.env.OVL_INITIAL_DC_OWNER_CONFIRMATION = '10000';
    const config = authConfig();
    expect(config.production).toBe(true);
    expect(cookieOptions({ protocol: 'http' } as never, 60, config.production)).toMatchObject({ secure: true, httpOnly: true, sameSite: 'strict' });
    const app = await createApp({} as never, { config, mail: { async send() {} } });
    try {
      expect((await app.inject({ url: '/openapi.json', remoteAddress: '203.0.113.7' })).statusCode).toBe(200);
      const rejected = await app.inject({ url: '/openapi.json', remoteAddress: '203.0.113.7', headers: { origin: 'https://other.example.test' } });
      expect(rejected.json().error.code).toBe('ORIGIN_INVALID');
    } finally { await app.close(); }
  });

  it('sends verification through the configured HTTP contract without logging tokens or provider failures', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);
    const adapter = new HttpMailAdapter({ endpoint: 'https://mail.example.test/send', apiKey: 'test-only', from: 'hello@example.test' });
    await adapter.send('verify', 'collector@example.test', 'https://shop.example.test/verify-email#token=test-only');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const options = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(options?.method).toBe('POST');
    expect(JSON.parse(String(options?.body))).toMatchObject({ from: 'hello@example.test', to: ['collector@example.test'] });
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 503 }));
    await expect(adapter.send('reset', 'collector@example.test', 'https://shop.example.test/reset-password#token=test-only')).rejects.toMatchObject({ code: 'MAIL_UNAVAILABLE' });
  });

  it('keeps development links in memory without logging their tokens', async () => {
    const terminal = new TerminalMailAdapter();
    const log = vi.spyOn(console, 'info').mockImplementation(() => {});
    await terminal.send('verify', 'collector@example.test', 'https://shop.example.test/verify-email#token=private');
    expect(terminal.latest('collector@example.test')?.link).toContain('#token=private');
    expect(JSON.stringify(log.mock.calls)).not.toContain('private');
    log.mockRestore();
  });
});
