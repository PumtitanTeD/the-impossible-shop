import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Database } from '../db.js';
import { ApiError, conflict, forbidden, notFound } from '../errors.js';
import { clearSessionCookie, verifyPassword } from '../services/auth.js';
import type { createAuthResolver } from '../services/auth.js';

type Resolver = ReturnType<typeof createAuthResolver>;
const ok = <T>(data: T, meta?: Record<string, unknown>) => meta ? { data, meta } : { data };
const idParam = z.strictObject({ id: z.string().min(1).max(100) });
const page = z.strictObject({ page: z.coerce.number().int().min(1).max(100_000).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) });
const avatar = z.string().max(500).refine((value) => value === '' || value.startsWith('/assets/') || /^https:\/\/[^\s]+$/.test(value), 'Use a local asset path or HTTPS URL');
const profileUpdate = z.strictObject({
  username: z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_]{2,29}$/).optional(),
  displayName: z.string().trim().min(2).max(80).optional(),
  avatarUrl: avatar.optional(), bio: z.string().trim().max(1000).optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).optional(),
  theme: z.enum(['system', 'dark', 'light']).optional(), emailUpdates: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0);

export async function registerUserRoutes(app: FastifyInstance, db: Database, auth: Resolver) {
  app.get('/users/me', async (request) => {
    const context = await auth.requireSession(request);
    const user = await db.user.findUniqueOrThrow({ where: { id: context.user.id }, select: {
      id: true, name: true, role: true, status: true, createdAt: true,
      credential: { select: { username: true, email: true, emailVerifiedAt: true } },
      profile: { select: { displayName: true, avatarUrl: true, bio: true, visibility: true } },
      preference: { select: { theme: true, emailUpdates: true } },
    } });
    return ok(user);
  });
  app.patch('/users/me', async (request) => {
    const context = await auth.requireSession(request);
    const input = profileUpdate.parse(request.body);
    const { username, displayName, avatarUrl, bio, visibility, theme, emailUpdates } = input;
    return ok(await db.$transaction(async (tx) => {
      if (username) await tx.userCredential.update({ where: { userId: context.user.id }, data: { username } });
      if (displayName) await tx.user.update({ where: { id: context.user.id }, data: { name: displayName } });
      if ([displayName, avatarUrl, bio, visibility].some((value) => value !== undefined)) {
        await tx.userProfile.update({ where: { userId: context.user.id }, data: { displayName, avatarUrl, bio, visibility } });
      }
      if (theme !== undefined || emailUpdates !== undefined) await tx.userPreference.update({ where: { userId: context.user.id }, data: { theme, emailUpdates } });
      await tx.securityAuditLog.create({ data: { userId: context.user.id, action: 'PROFILE_UPDATED' } });
      return tx.user.findUniqueOrThrow({ where: { id: context.user.id }, select: { id: true, name: true, credential: { select: { username: true } }, profile: true, preference: true } });
    }));
  });
  app.get('/users/me/collection', async (request) => {
    const context = await auth.requireSession(request);
    return ok(await db.product.findMany({ where: { ownerId: context.user.id, status: 'ACTIVE' }, include: { listing: true }, orderBy: { createdAt: 'desc' } }));
  });
  app.get('/users/me/wallet', async (request) => {
    const context = await auth.requireSession(request);
    return ok(await db.wallet.findUniqueOrThrow({ where: { userId: context.user.id } }));
  });
  app.get('/users/me/transactions', async (request) => {
    const context = await auth.requireSession(request); const query = page.parse(request.query);
    const where = { walletUserId: context.user.id };
    const [total, rows] = await db.$transaction([db.walletTransaction.count({ where }), db.walletTransaction.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * query.limit, take: query.limit })]);
    return ok(rows, { total, ...query });
  });
  app.get('/users/me/wishlist', async (request) => {
    const context = await auth.requireSession(request);
    return ok(await db.wishlist.findMany({ where: { userId: context.user.id }, include: { product: true }, orderBy: { createdAt: 'desc' } }));
  });
  app.get('/users/me/followers', async (request) => {
    const context = await auth.requireSession(request);
    return ok(await db.follow.findMany({ where: { creatorId: context.user.id }, select: { createdAt: true, follower: { select: { id: true, name: true, credential: { select: { username: true } } } } } }));
  });
  app.get('/users/me/following', async (request) => {
    const context = await auth.requireSession(request);
    return ok(await db.follow.findMany({ where: { followerId: context.user.id }, select: { createdAt: true, creator: { select: { id: true, name: true, credential: { select: { username: true } } } } } }));
  });
  app.get('/users/:username', async (request) => {
    const { username } = z.strictObject({ username: z.string().toLowerCase().min(3).max(30) }).parse(request.params);
    const credential = await db.userCredential.findUnique({ where: { username }, include: { user: { include: { profile: true } } } });
    if (!credential || credential.user.status !== 'ACTIVE' || credential.user.profile?.visibility !== 'PUBLIC') notFound('User');
    const userId = credential.userId;
    const [created, owned, followers, following] = await db.$transaction([
      db.product.count({ where: { creatorId: userId, status: 'ACTIVE' } }), db.product.count({ where: { ownerId: userId, status: 'ACTIVE' } }),
      db.follow.count({ where: { creatorId: userId } }), db.follow.count({ where: { followerId: userId } }),
    ]);
    return ok({ id: userId, username, displayName: credential.user.profile.displayName, avatarUrl: credential.user.profile.avatarUrl, bio: credential.user.profile.bio, createdAt: credential.user.createdAt, statistics: { created, owned, followers, following } });
  });
  app.get('/users/:username/collection', async (request) => {
    const { username } = z.strictObject({ username: z.string().toLowerCase().min(3).max(30) }).parse(request.params);
    const credential = await db.userCredential.findUnique({ where: { username }, include: { user: { include: { profile: true } } } });
    if (!credential || credential.user.status !== 'ACTIVE' || credential.user.profile?.visibility !== 'PUBLIC') notFound('User');
    return ok(await db.product.findMany({ where: { ownerId: credential.userId, status: 'ACTIVE' }, include: { listing: true }, orderBy: { createdAt: 'desc' } }));
  });
  app.post('/users/:id/follow', async (request) => {
    const context = await auth.requireSession(request); const { id } = idParam.parse(request.params);
    if (id === context.user.id) conflict('Cannot follow yourself');
    const target = await db.user.findUnique({ where: { id }, include: { profile: true } });
    if (!target || target.status !== 'ACTIVE' || (target.kind === 'REGISTERED' && target.profile?.visibility !== 'PUBLIC')) notFound('User');
    return ok(await db.follow.upsert({ where: { followerId_creatorId: { followerId: context.user.id, creatorId: id } }, create: { followerId: context.user.id, creatorId: id }, update: {} }));
  });
  app.delete('/users/:id/follow', async (request) => {
    const context = await auth.requireSession(request); const { id } = idParam.parse(request.params);
    await db.follow.deleteMany({ where: { followerId: context.user.id, creatorId: id } });
    return ok({ removed: true });
  });
  app.post('/users/me/deactivate', async (request, reply) => {
    const context = await auth.requireSession(request);
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: context.user.id }, data: { status: 'SUSPENDED' } });
      await tx.listing.updateMany({ where: { sellerId: context.user.id, status: 'ACTIVE' }, data: { status: 'CANCELLED' } });
      await tx.session.updateMany({ where: { userId: context.user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.securityAuditLog.create({ data: { userId: context.user.id, action: 'SELF_DEACTIVATE' } });
    });
    clearSessionCookie(reply, request);
    return ok({ deactivated: true });
  });
  app.delete('/users/me', async (request, reply) => {
    const context = await auth.requireSession(request);
    const { password } = z.strictObject({ password: z.string().min(1) }).parse(request.body);
    const credential = await db.userCredential.findUniqueOrThrow({ where: { userId: context.user.id } });
    if (!(await verifyPassword(credential.passwordHash, password))) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid credentials');
    await db.$transaction(async (tx) => {
      await tx.listing.updateMany({ where: { sellerId: context.user.id, status: 'ACTIVE' }, data: { status: 'CANCELLED' } });
      await tx.session.updateMany({ where: { userId: context.user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.userCredential.delete({ where: { userId: context.user.id } });
      await tx.userProfile.delete({ where: { userId: context.user.id } });
      await tx.userPreference.delete({ where: { userId: context.user.id } });
      await tx.wishlist.deleteMany({ where: { userId: context.user.id } });
      await tx.like.deleteMany({ where: { userId: context.user.id } });
      await tx.follow.deleteMany({ where: { OR: [{ followerId: context.user.id }, { creatorId: context.user.id }] } });
      await tx.user.update({ where: { id: context.user.id }, data: { name: 'Deleted explorer', status: 'DELETED', deletedAt: new Date() } });
      await tx.securityAuditLog.create({ data: { userId: context.user.id, action: 'ACCOUNT_DELETED' } });
    });
    clearSessionCookie(reply, request);
    return ok({ deleted: true, historyRetained: true });
  });

  async function staff(request: Parameters<Resolver['requireSession']>[0], required: 'MODERATOR' | 'ADMIN' = 'ADMIN') {
    const context = await auth.requireSession(request);
    if (required === 'ADMIN' ? context.user.role !== 'ADMIN' : !['MODERATOR', 'ADMIN'].includes(context.user.role)) forbidden();
    return context;
  }
  app.get('/admin/users', async (request) => {
    await staff(request);
    const query = page.parse(request.query);
    const [total, rows] = await db.$transaction([
      db.user.count(), db.user.findMany({ select: { id: true, name: true, role: true, kind: true, status: true, createdAt: true, credential: { select: { username: true, email: true, emailVerifiedAt: true } } }, orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * query.limit, take: query.limit }),
    ]);
    return ok(rows, { total, ...query });
  });
  app.get('/admin/users/:id', async (request) => {
    await staff(request); const { id } = idParam.parse(request.params);
    const user = await db.user.findUnique({ where: { id }, select: { id: true, name: true, role: true, kind: true, status: true, createdAt: true, credential: { select: { username: true, email: true, emailVerifiedAt: true } }, wallet: { select: { balance: true } } } });
    if (!user) notFound('User');
    return ok(user);
  });
  app.patch('/admin/users/:id/status', async (request) => {
    const context = await staff(request); const { id } = idParam.parse(request.params);
    const { status } = z.strictObject({ status: z.enum(['ACTIVE', 'SUSPENDED', 'BANNED']) }).parse(request.body);
    if (id === context.user.id) throw new ApiError(403, 'FORBIDDEN', 'Cannot change your own status');
    return ok(await db.$transaction(async (tx) => {
      const target = await tx.user.findUnique({ where: { id } });
      if (!target || target.status === 'DELETED') notFound('User');
      const changed = await tx.user.update({ where: { id }, data: { status } });
      if (status !== 'ACTIVE') {
        await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
        await tx.listing.updateMany({ where: { sellerId: id, status: 'ACTIVE' }, data: { status: 'CANCELLED' } });
      }
      await tx.adminAuditLog.create({ data: { adminId: context.user.id, action: 'CHANGE_USER_STATUS', targetId: id, details: status } });
      return { id: changed.id, status: changed.status };
    }));
  });
  app.patch('/admin/users/:id/role', async (request) => {
    const context = await staff(request); const { id } = idParam.parse(request.params);
    const { role } = z.strictObject({ role: z.enum(['USER', 'MODERATOR', 'ADMIN']) }).parse(request.body);
    if (id === context.user.id) throw new ApiError(403, 'FORBIDDEN', 'Cannot change your own role');
    return ok(await db.$transaction(async (tx) => {
      const target = await tx.user.findUnique({ where: { id } });
      if (!target || target.kind !== 'REGISTERED' || target.status === 'DELETED') notFound('User');
      const changed = await tx.user.update({ where: { id }, data: { role } });
      await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.adminAuditLog.create({ data: { adminId: context.user.id, action: 'CHANGE_USER_ROLE', targetId: id, details: role } });
      return { id: changed.id, role: changed.role };
    }));
  });
  app.get('/admin/audit-logs', async (request) => {
    await staff(request); const query = page.parse(request.query);
    const [total, rows] = await db.$transaction([db.adminAuditLog.count(), db.adminAuditLog.findMany({ orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * query.limit, take: query.limit })]);
    return ok(rows, { total, ...query });
  });
  app.get('/admin/security-audit-logs', async (request) => {
    await staff(request); const query = page.parse(request.query);
    const [total, rows] = await db.$transaction([db.securityAuditLog.count(), db.securityAuditLog.findMany({ orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * query.limit, take: query.limit })]);
    return ok(rows, { total, ...query });
  });
  app.get('/admin/reports', async (request) => {
    await staff(request, 'MODERATOR'); const query = page.parse(request.query);
    const [total, rows] = await db.$transaction([db.report.count(), db.report.findMany({ orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * query.limit, take: query.limit })]);
    return ok(rows, { total, ...query });
  });
  app.post('/admin/reports/:id/resolve', async (request) => {
    const context = await staff(request, 'MODERATOR'); const { id } = idParam.parse(request.params);
    return ok(await db.$transaction(async (tx) => {
      const changed = await tx.report.updateMany({ where: { id, status: 'OPEN' }, data: { status: 'RESOLVED', resolverId: context.user.id, resolvedAt: new Date() } });
      if (!changed.count) conflict('Report is not open');
      await tx.adminAuditLog.create({ data: { adminId: context.user.id, action: 'RESOLVE_REPORT', targetId: id } });
      return tx.report.findUniqueOrThrow({ where: { id } });
    }));
  });
}
