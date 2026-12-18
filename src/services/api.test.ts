import { afterEach, expect, test, vi } from 'vitest';
import { api, ApiError } from './api';

afterEach(() => vi.unstubAllGlobals());

test('authenticated mutation requests CSRF and sends the browser cookie', async () => {
  const calls: Array<[string, RequestInit]> = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push([url, init]);
    return new Response(JSON.stringify({ data: calls.length === 1 ? { csrfToken: 'csrf-123' } : { removed: true } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  await api('/me/wishlist/OVL-001', { method: 'DELETE' });
  expect(calls.map(([url]) => url)).toEqual(['/backend/api/v1/auth/csrf', '/backend/me/wishlist/OVL-001']);
  expect(calls[1][1].credentials).toBe('same-origin');
  expect(new Headers(calls[1][1].headers).get('x-csrf-token')).toBe('csrf-123');
});

test('public login does not need a CSRF token and returns a typed error', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: null, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' } }), { status: 401 }));
  vi.stubGlobal('fetch', fetchMock);
  await expect(api('/api/v1/auth/login', { method: 'POST', body: { identifier: 'wrong', password: 'wrong' }, allow401: true })).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' } satisfies Partial<ApiError>);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('public community profile request omits session cookies', async () => {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ data: { id: 'creator-1', name: 'Public Creator' } }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  await api('/creators/creator-1', { anonymous: true });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][0]).toBe('/backend/creators/creator-1');
  expect(fetchMock.mock.calls[0][1].credentials).toBe('omit');
});

test('concurrent mutations keep each CSRF issue adjacent to its write', async () => {
  const paths: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    paths.push(url);
    return new Response(JSON.stringify({ data: url.endsWith('/csrf') ? { csrfToken: `token-${paths.length}` } : { removed: true } }), { status: 200 });
  });
  await Promise.all([
    api('/me/wishlist/one', { method: 'PUT' }),
    api('/me/wishlist/two', { method: 'PUT' }),
  ]);
  expect(paths).toEqual(['/backend/api/v1/auth/csrf', '/backend/me/wishlist/one', '/backend/api/v1/auth/csrf', '/backend/me/wishlist/two']);
});
