import { staticShowcase } from '../config/staticShowcase';

export type ApiMeta = { total: number; page: number; limit: number };
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

const configuredBase = import.meta.env.VITE_API_BASE || '/backend';
if (!configuredBase.startsWith('/') || configuredBase.startsWith('//')) throw new Error('VITE_API_BASE must be a same-origin path');
const base = configuredBase.replace(/\/$/, '');
let unauthorized: (() => void) | undefined;
export const onUnauthorized = (handler: () => void) => { unauthorized = handler; };
let mutationTail: Promise<void> = Promise.resolve();

export async function api<T>(path: string, options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; idempotencyKey?: string; allow401?: boolean; anonymous?: boolean } = {}): Promise<{ data: T; meta?: ApiMeta }> {
  if (staticShowcase) throw new ApiError(503, 'STATIC_SHOWCASE', 'This feature requires the Backend and is unavailable in this website preview.');
  const method = options.method ?? 'GET';
  if (method === 'GET') return request<T>(path, options);
  const previous = mutationTail;
  let release!: () => void;
  mutationTail = new Promise<void>(resolve => { release = resolve; });
  await previous;
  try { return await request<T>(path, options); }
  finally { release(); }
}

async function request<T>(path: string, options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; idempotencyKey?: string; allow401?: boolean; anonymous?: boolean }): Promise<{ data: T; meta?: ApiMeta }> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
  const publicAuth = ['/api/v1/auth/register', '/api/v1/auth/login', '/api/v1/auth/forgot-password', '/api/v1/auth/reset-password', '/api/v1/auth/verify-email'].includes(path);
  if (method !== 'GET' && !publicAuth) {
    const csrf = await api<{ csrfToken: string }>('/api/v1/auth/csrf');
    headers['x-csrf-token'] = csrf.data.csrfToken;
  }
  let response: Response;
  try {
    response = await fetch(base + path, { method, headers, credentials: options.anonymous ? 'omit' : 'same-origin', body: options.body === undefined ? undefined : JSON.stringify(options.body) });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the Backend. Check that both development servers are running.');
  }
  let payload: { data?: T; meta?: ApiMeta; error?: { code?: string; message?: string } };
  try { payload = await response.json(); }
  catch { throw new ApiError(response.status, 'BAD_RESPONSE', 'The Backend returned an unreadable response.'); }
  if (!response.ok) {
    if (response.status === 401 && !options.allow401) unauthorized?.();
    throw new ApiError(response.status, payload.error?.code ?? 'REQUEST_FAILED', payload.error?.message ?? `Request failed (${response.status}).`);
  }
  return { data: payload.data as T, meta: payload.meta };
}

export async function allPages<T>(path: string): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; page <= 1000; page++) {
    const separator = path.includes('?') ? '&' : '?';
    const response = await api<T[]>(`${path}${separator}page=${page}&limit=100`);
    rows.push(...response.data);
    if (!response.meta || rows.length >= response.meta.total || response.data.length === 0) return rows;
  }
  throw new ApiError(0, 'PAGINATION_LIMIT', 'The result is too large to display.');
}
