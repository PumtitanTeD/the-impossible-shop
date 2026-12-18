import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { Prisma } from '../../generated/postgresql/client.js';
import type { Database } from '../db.js';
import { forbidden, notFound } from '../errors.js';
import type { createAuthResolver } from '../services/auth.js';
import { adjustAdminWallet, adjustmentTypes, adminWalletTransactionSelect, toAdjustment } from '../services/admin-wallet.js';

type Resolver = ReturnType<typeof createAuthResolver>;
const idParam = z.strictObject({ userId: z.string().min(1).max(100) });
const adjustmentBody = z.strictObject({
  type: z.enum(adjustmentTypes),
  amount: z.number().int().positive().max(2_147_483_647),
  reason: z.string().trim().min(5).max(500),
  referenceId: z.string().trim().min(1).max(100).optional(),
});
const keySchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$/, 'Use a unique 16–128 character Idempotency-Key');
const pageQuery = z.strictObject({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
const searchQuery = pageQuery.extend({
  userId: z.string().min(1).max(100).optional(),
  type: z.enum(adjustmentTypes).optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  reason: z.string().trim().min(1).max(100).optional(),
  referenceId: z.string().trim().min(1).max(100).optional(),
  adminActorId: z.string().min(1).max(100).optional(),
}).refine((query) => !query.from || !query.to || Date.parse(query.from) <= Date.parse(query.to), { message: 'from must be before to' });
const ok = <T>(data: T, meta?: Record<string, unknown>) => meta ? { data, meta } : { data };

export async function registerAdminWalletRoutes(app: FastifyInstance, db: Database, auth: Resolver) {
  async function requireAdmin(request: FastifyRequest) {
    const context = await auth.requireSession(request);
    if (context.user.role !== 'ADMIN') forbidden();
    return context.user;
  }
  async function existingUser(userId: string) {
    const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, name: true, kind: true, status: true } });
    if (!user) notFound('User');
    return user;
  }

  app.get('/admin/users/:userId/wallet', async (request) => {
    await requireAdmin(request);
    const { userId } = idParam.parse(request.params);
    const user = await existingUser(userId);
    const wallet = await db.wallet.findUnique({ where: { userId }, select: { balance: true } });
    if (!wallet) notFound('Wallet');
    return ok({ userId, name: user.name, kind: user.kind, status: user.status, balance: wallet.balance });
  });

  app.get('/admin/users/:userId/wallet/transactions', async (request) => {
    await requireAdmin(request);
    const { userId } = idParam.parse(request.params);
    const query = pageQuery.parse(request.query);
    await existingUser(userId);
    const where: Prisma.WalletTransactionWhereInput = { walletUserId: userId };
    const [total, rows] = await db.$transaction([
      db.walletTransaction.count({ where }),
      db.walletTransaction.findMany({ where, select: adminWalletTransactionSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (query.page - 1) * query.limit, take: query.limit }),
    ]);
    return ok(rows, { total, ...query });
  });

  app.post('/admin/users/:userId/wallet/adjustments', async (request, reply) => {
    const actor = await requireAdmin(request);
    const { userId } = idParam.parse(request.params);
    const input = adjustmentBody.parse(request.body);
    const key = keySchema.parse(request.headers['idempotency-key']);
    const result = await adjustAdminWallet(db, actor.id, userId, input, key);
    return reply.code(result.replayed ? 200 : 201).send(ok(result));
  });

  app.get('/admin/wallet/adjustments', async (request) => {
    await requireAdmin(request);
    const query = searchQuery.parse(request.query);
    const where: Prisma.WalletTransactionWhereInput = {
      kind: query.type ?? { in: [...adjustmentTypes] },
      ...(query.userId ? { walletUserId: query.userId } : {}),
      ...(query.adminActorId ? { adminActorId: query.adminActorId } : {}),
      ...(query.referenceId ? { referenceId: query.referenceId } : {}),
      ...(query.reason ? { reason: { contains: query.reason } } : {}),
      ...(query.from || query.to ? { createdAt: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } } : {}),
    };
    const [total, rows] = await db.$transaction([
      db.walletTransaction.count({ where }),
      db.walletTransaction.findMany({ where, select: adminWalletTransactionSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (query.page - 1) * query.limit, take: query.limit }),
    ]);
    return ok(rows.map((row) => toAdjustment(row)), { total, page: query.page, limit: query.limit });
  });
}
