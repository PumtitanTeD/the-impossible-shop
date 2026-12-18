import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Prisma } from '../../generated/postgresql/client.js';
import type { Database } from '../db.js';
import type { AuthConfig } from '../config.js';
import { ApiError, conflict } from '../errors.js';
import { RESET_MINUTES, VERIFY_HOURS, TerminalMailAdapter, clearSessionCookie, createSession, digest, freshToken, hashPassword, setSessionCookie, verifyPassword, type MailAdapter } from '../services/auth.js';
import type { createAuthResolver } from '../services/auth.js';

const username = z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_]{2,29}$/, 'Use 3–30 lowercase letters, digits or underscores');
const email = z.email().trim().toLowerCase().max(254);
const password = z.string().min(12).max(128).regex(/[A-Za-z]/).regex(/[0-9]/);
const registerBody = z.strictObject({ username, email, password, displayName: z.string().trim().min(2).max(80).optional() });
const loginBody = z.strictObject({ identifier: z.string().trim().min(3).max(254), password: z.string().min(1).max(128) });
const tokenBody = z.strictObject({ token: z.string().min(32).max(128) });
const ok = <T>(data: T) => ({ data });

type Resolver = ReturnType<typeof createAuthResolver>;

export async function registerAuthRoutes(app: FastifyInstance, db: Database, config: AuthConfig, mail: MailAdapter, auth: Resolver) {
  const dummyHash = await hashPassword(freshToken());
  const failures = new Map<string, { count: number; until: number }>();

  app.post('/auth/register', { config: { rateLimit: { max: 12, timeWindow: '1 hour' } } }, async (request, reply) => {
    const input = registerBody.parse(request.body);
    const existing = await db.userCredential.findFirst({ where: { OR: [{ username: input.username }, { email: input.email }] }, select: { userId: true } });
    if (existing) throw new ApiError(409, 'ACCOUNT_EXISTS', 'Username or email is already in use');
    const userId = randomUUID();
    const hash = await hashPassword(input.password);
    const rawVerification = freshToken();
    const created = await db.$transaction(async (tx) => {
      const user = await tx.user.create({ data: {
        id: userId, name: input.displayName ?? input.username, role: 'USER', kind: 'REGISTERED', status: 'ACTIVE',
        credential: { create: { username: input.username, email: input.email, passwordHash: hash } },
        profile: { create: { displayName: input.displayName ?? input.username } },
        preference: { create: {} },
        wallet: { create: { balance: 0 } },
      } });
      await tx.emailVerificationToken.create({ data: { userId, tokenHash: digest(rawVerification), expiresAt: new Date(Date.now() + VERIFY_HOURS * 3600000) } });
      await tx.securityAuditLog.create({ data: { userId, action: 'REGISTER' } });
      return user;
    });
    const session = await createSession(db, userId, config);
    setSessionCookie(reply, request, session.rawToken, config);
    await mail.send('verify', input.email, `${config.origin}/verify-email#token=${rawVerification}`);
    return reply.code(201).send(ok({ id: created.id, username: input.username, displayName: created.name, emailVerified: false }));
  });

  app.post('/auth/login', async (request, reply) => {
    const input = loginBody.parse(request.body);
    const identifier = input.identifier.toLowerCase();
    const key = `${request.ip}:${identifier}`;
    const state = failures.get(key);
    if (state && state.until > Date.now() && state.count >= 5) throw new ApiError(429, 'LOGIN_LOCKED', 'Too many login attempts; retry later');
    const credential = await db.userCredential.findFirst({ where: { OR: [{ username: identifier }, { email: identifier }] }, include: { user: true } });
    const valid = await verifyPassword(credential?.passwordHash ?? dummyHash, input.password).catch(() => false);
    if (!credential || !valid || credential.user.status !== 'ACTIVE' || credential.user.kind !== 'REGISTERED') {
      const previous = state && state.until > Date.now() ? state.count : 0;
      failures.set(key, { count: previous + 1, until: Date.now() + 15 * 60 * 1000 });
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid credentials');
    }
    failures.delete(key);
    const session = await createSession(db, credential.userId, config);
    setSessionCookie(reply, request, session.rawToken, config);
    await db.securityAuditLog.create({ data: { userId: credential.userId, action: 'LOGIN' } });
    return ok({ id: credential.userId, username: credential.username, displayName: credential.user.name, role: credential.user.role });
  });

  app.get('/auth/me', async (request) => {
    const context = await auth.requireSession(request);
    const credential = await db.userCredential.findUniqueOrThrow({ where: { userId: context.user.id }, select: { username: true, email: true, emailVerifiedAt: true } });
    return ok({ ...context.user, username: credential.username, email: credential.email, emailVerified: !!credential.emailVerifiedAt, sessionId: context.session.id });
  });
  if (!config.production && mail instanceof TerminalMailAdapter) {
    app.get('/auth/dev-mail', async (request) => {
      const context = await auth.requireSession(request);
      const credential = await db.userCredential.findUniqueOrThrow({ where: { userId: context.user.id }, select: { email: true } });
      return ok(mail.latest(credential.email));
    });
  }
  app.get('/auth/csrf', async (request) => ok({ csrfToken: await auth.newCsrf(request) }));
  app.post('/auth/logout', async (request, reply) => {
    const context = await auth.requireSession(request);
    await db.session.update({ where: { id: context.session.id }, data: { revokedAt: new Date() } });
    clearSessionCookie(reply, request, config.production);
    return ok({ loggedOut: true });
  });
  app.post('/auth/logout-all', async (request, reply) => {
    const context = await auth.requireSession(request);
    await db.session.updateMany({ where: { userId: context.user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    clearSessionCookie(reply, request, config.production);
    return ok({ loggedOut: true });
  });
  app.get('/auth/sessions', async (request) => {
    const context = await auth.requireSession(request);
    const rows = await db.session.findMany({ where: { userId: context.user.id, revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true, createdAt: true, expiresAt: true, lastSeenAt: true }, orderBy: { createdAt: 'desc' } });
    return ok(rows.map((row) => ({ ...row, current: row.id === context.session.id })));
  });
  app.delete('/auth/sessions/:id', async (request, reply) => {
    const context = await auth.requireSession(request);
    const { id } = z.strictObject({ id: z.uuid() }).parse(request.params);
    const changed = await db.session.updateMany({ where: { id, userId: context.user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (!changed.count) throw new ApiError(404, 'NOT_FOUND', 'Session not found');
    if (id === context.session.id) clearSessionCookie(reply, request, config.production);
    return ok({ revoked: true });
  });
  app.post('/auth/change-password', async (request, reply) => {
    const context = await auth.requireSession(request);
    const input = z.strictObject({ currentPassword: z.string().min(1), newPassword: password }).parse(request.body);
    const credential = await db.userCredential.findUniqueOrThrow({ where: { userId: context.user.id } });
    if (!(await verifyPassword(credential.passwordHash, input.currentPassword))) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid credentials');
    const nextHash = await hashPassword(input.newPassword);
    await db.$transaction(async (tx) => {
      await tx.userCredential.update({ where: { userId: context.user.id }, data: { passwordHash: nextHash } });
      await tx.session.updateMany({ where: { userId: context.user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.securityAuditLog.create({ data: { userId: context.user.id, action: 'PASSWORD_CHANGED' } });
    });
    clearSessionCookie(reply, request, config.production);
    return ok({ changed: true, sessionsRevoked: true });
  });
  app.post('/auth/forgot-password', async (request) => {
    const { email: address } = z.strictObject({ email }).parse(request.body);
    const credential = await db.userCredential.findUnique({ where: { email: address }, include: { user: true } });
    if (credential?.user.status === 'ACTIVE' && credential.user.kind === 'REGISTERED') {
      const token = freshToken();
      await db.$transaction(async (tx) => {
        await tx.passwordResetToken.updateMany({ where: { userId: credential.userId, usedAt: null }, data: { usedAt: new Date() } });
        await tx.passwordResetToken.create({ data: { userId: credential.userId, tokenHash: digest(token), expiresAt: new Date(Date.now() + RESET_MINUTES * 60000) } });
      });
      try { await mail.send('reset', address, `${config.origin}/reset-password#token=${token}`); }
      catch { /* Keep the response identical for known and unknown addresses. */ }
    }
    return ok({ message: 'If the account exists, reset instructions have been sent.' });
  });
  app.post('/auth/reset-password', async (request, reply) => {
    const { token, newPassword } = z.strictObject({ token: tokenBody.shape.token, newPassword: password }).parse(request.body);
    const record = await db.passwordResetToken.findUnique({ where: { tokenHash: digest(token) }, include: { user: true } });
    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now() || record.user.status !== 'ACTIVE') throw new ApiError(400, 'INVALID_RESET_TOKEN', 'Reset link is invalid or expired');
    const hash = await hashPassword(newPassword);
    await db.$transaction(async (tx) => {
      const claimed = await tx.passwordResetToken.updateMany({ where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
      if (claimed.count !== 1) conflict('Reset link was already used');
      await tx.userCredential.update({ where: { userId: record.userId }, data: { passwordHash: hash } });
      await tx.session.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.securityAuditLog.create({ data: { userId: record.userId, action: 'PASSWORD_RESET' } });
    });
    clearSessionCookie(reply, request, config.production);
    return ok({ reset: true });
  });
  app.post('/auth/request-verification', { config: { rateLimit: { max: 3, timeWindow: '1 hour' } } }, async (request) => {
    const context = await auth.requireSession(request);
    const credential = await db.userCredential.findUniqueOrThrow({ where: { userId: context.user.id } });
    if (!credential.emailVerifiedAt) {
      const token = freshToken();
      await db.emailVerificationToken.create({ data: { userId: context.user.id, tokenHash: digest(token), expiresAt: new Date(Date.now() + VERIFY_HOURS * 3600000) } });
      await mail.send('verify', credential.email, `${config.origin}/verify-email#token=${token}`);
    }
    return ok({ message: 'If verification is needed, instructions have been sent.' });
  });
  app.post('/auth/verify-email', async (request) => {
    const { token } = tokenBody.parse(request.body);
    const record = await db.emailVerificationToken.findUnique({ where: { tokenHash: digest(token) }, include: { user: true } });
    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now() || record.user.status !== 'ACTIVE') throw new ApiError(400, 'INVALID_VERIFICATION_TOKEN', 'Verification link is invalid or expired');
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await db.$transaction(async (tx) => {
          const claimed = await tx.emailVerificationToken.updateMany({ where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
          if (!claimed.count) conflict('Verification link was already used');
          const first = await tx.userCredential.updateMany({ where: { userId: record.userId, emailVerifiedAt: null }, data: { emailVerifiedAt: new Date() } });
          if (first.count === 1) {
            const wallet = await tx.wallet.findUniqueOrThrow({ where: { userId: record.userId } });
            if (wallet.balance + config.initialWalletDc > 2_147_483_647) conflict('Wallet balance limit exceeded');
            const updated = await tx.wallet.update({ where: { userId: record.userId }, data: { balance: { increment: config.initialWalletDc } } });
            await tx.walletTransaction.create({ data: { walletUserId: record.userId, delta: config.initialWalletDc, balanceBefore: wallet.balance, balanceAfter: updated.balance, kind: 'INITIAL_GRANT' } });
            await tx.securityAuditLog.create({ data: { userId: record.userId, action: 'EMAIL_VERIFIED' } });
          }
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
        break;
      } catch (error) {
        if ((error as { code?: string }).code !== 'P2034' || attempt === 2) throw error;
      }
    }
    return ok({ verified: true });
  });
}
