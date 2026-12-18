import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import argon2 from 'argon2';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Database } from '../db.js';
import type { AuthConfig } from '../config.js';
import { ApiError } from '../errors.js';

export const COOKIE_NAME = 'ovl_session';
export const SESSION_BYTES = 32;
export const RESET_MINUTES = 30;
export const VERIFY_HOURS = 24;

export type MailAdapter = {
  send(kind: 'verify' | 'reset', email: string, link: string): Promise<void>;
};

export class TerminalMailAdapter implements MailAdapter {
  private readonly outbox = new Map<string, { kind: 'verify' | 'reset'; link: string }[]>();
  async send(kind: 'verify' | 'reset', email: string, link: string) {
    this.outbox.set(email, [...(this.outbox.get(email) ?? []), { kind, link }].slice(-5));
    console.info(`[DEV MAIL] ${kind} prepared; open the authenticated development mailbox`);
  }
  latest(email: string) { return this.outbox.get(email)?.at(-1) ?? null; }
}

export class HttpMailAdapter implements MailAdapter {
  constructor(private readonly settings: NonNullable<AuthConfig['mail']>) {}
  async send(kind: 'verify' | 'reset', email: string, link: string) {
    const subject = kind === 'verify' ? 'Verify your The Impossible Shop email' : 'Reset your The Impossible Shop password';
    let response: Response;
    try {
      response = await fetch(this.settings.endpoint, { method: 'POST', headers: { Authorization: `Bearer ${this.settings.apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: this.settings.from, to: [email], subject, text: `${subject}: ${link}` }), signal: AbortSignal.timeout(10000) });
    } catch { throw new ApiError(503, 'MAIL_UNAVAILABLE', 'Email delivery is temporarily unavailable'); }
    if (!response.ok) throw new ApiError(503, 'MAIL_UNAVAILABLE', 'Email delivery is temporarily unavailable');
  }
}

export type AuthContext = {
  user: { id: string; name: string; role: string; status: string; kind: string };
  session: { id: string; expiresAt: Date };
  rawToken: string;
};

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const freshToken = () => randomBytes(SESSION_BYTES).toString('base64url');
export const passwordOptions = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;
export const hashPassword = (value: string) => argon2.hash(value, passwordOptions);
export const verifyPassword = (hash: string, value: string) => argon2.verify(hash, value);

export function cookieOptions(request: FastifyRequest, maxAge?: number, production = false) {
  return { path: '/', httpOnly: true, sameSite: 'strict' as const, secure: production || request.protocol === 'https', ...(maxAge === undefined ? {} : { maxAge }) };
}

export async function createSession(db: Database, userId: string, config: AuthConfig) {
  const rawToken = freshToken();
  const expiresAt = new Date(Date.now() + config.sessionHours * 60 * 60 * 1000);
  const session = await db.session.create({ data: { userId, tokenHash: digest(rawToken), expiresAt } });
  return { session, rawToken };
}

export function setSessionCookie(reply: FastifyReply, request: FastifyRequest, token: string, config: AuthConfig) {
  reply.setCookie(COOKIE_NAME, token, cookieOptions(request, config.sessionHours * 60 * 60, config.production));
}

export function clearSessionCookie(reply: FastifyReply, request: FastifyRequest, production = false) {
  reply.clearCookie(COOKIE_NAME, cookieOptions(request, undefined, production));
}

export function createAuthResolver(db: Database) {
  const cache = new WeakMap<FastifyRequest, AuthContext>();
  async function requireSession(request: FastifyRequest): Promise<AuthContext> {
    const cached = cache.get(request);
    if (cached) return cached;
    const rawToken = request.cookies?.[COOKIE_NAME];
    if (!rawToken || !/^[A-Za-z0-9_-]{43}$/.test(rawToken)) throw new ApiError(401, 'AUTH_REQUIRED', 'Sign in required');
    const found = await db.session.findUnique({ where: { tokenHash: digest(rawToken) }, include: { user: true } });
    if (!found || found.revokedAt || found.expiresAt.getTime() <= Date.now()) throw new ApiError(401, 'SESSION_INVALID', 'Session expired or revoked');
    if (found.user.kind !== 'REGISTERED' || found.user.status === 'DELETED') throw new ApiError(401, 'SESSION_INVALID', 'Session expired or revoked');
    if (found.user.status !== 'ACTIVE') throw new ApiError(403, 'ACCOUNT_RESTRICTED', 'Account is not active');
    const context: AuthContext = { user: { id: found.user.id, name: found.user.name, role: found.user.role, kind: found.user.kind, status: found.user.status }, session: { id: found.id, expiresAt: found.expiresAt }, rawToken };
    cache.set(request, context);
    return context;
  }
  async function requireCsrf(request: FastifyRequest) {
    const context = await requireSession(request);
    const supplied = request.headers['x-csrf-token'];
    const record = await db.session.findUnique({ where: { id: context.session.id }, select: { csrfHash: true, revokedAt: true } });
    if (!record || record.revokedAt || typeof supplied !== 'string' || !record.csrfHash || !/^[A-Za-z0-9_-]{43}$/.test(supplied)) throw new ApiError(403, 'CSRF_INVALID', 'Missing or invalid CSRF token');
    const actual = Buffer.from(digest(supplied), 'hex');
    const expected = Buffer.from(record.csrfHash, 'hex');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new ApiError(403, 'CSRF_INVALID', 'Missing or invalid CSRF token');
    return context;
  }
  async function newCsrf(request: FastifyRequest) {
    const context = await requireSession(request);
    const token = freshToken();
    await db.session.update({ where: { id: context.session.id }, data: { csrfHash: digest(token), lastSeenAt: new Date() } });
    return token;
  }
  return { requireSession, requireCsrf, newCsrf };
}
