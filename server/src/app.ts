import Fastify, { type FastifyRequest } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import cookie from '@fastify/cookie';
import { z } from 'zod';
import { Prisma } from '../generated/postgresql/client.js';
import type { Database } from './db.js';
import { ApiError, conflict, forbidden, mapError, notFound } from './errors.js';
import { cancelListing, listProduct, purchaseProduct } from './services/economy.js';
import { reviewSubmission } from './services/submissions.js';
import { openapi } from './openapi.js';
import { authConfig, type AuthConfig } from './config.js';
import { createAuthResolver, HttpMailAdapter, TerminalMailAdapter, type MailAdapter } from './services/auth.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerUserRoutes } from './routes/users.js';
import { registerAdminWalletRoutes } from './routes/admin-wallet.js';

const idParam = z.strictObject({ id: z.string().min(1).max(100) });
const productParam = z.strictObject({ productId: z.string().min(1).max(100) });
const pageQuery = z.strictObject({ page: z.coerce.number().int().min(1).max(100_000).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) });
const marketInput = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]{1,39}$/), name: z.string().trim().min(2).max(100),
  shortName: z.string().trim().min(2).max(50), tagline: z.string().trim().min(2).max(200),
  description: z.string().trim().min(5).max(1000), symbol: z.string().min(1).max(8), tone: z.string().regex(/^[a-z]{2,30}$/),
});
const productInput = z.strictObject({
  name: z.string().trim().min(2).max(120), description: z.string().trim().min(10).max(3000),
  marketId: z.string().min(1).max(40), creatorId: z.string().min(1).max(100),
  rarity: z.enum(['Uncommon', 'Rare', 'Legendary', 'Mythic']), image: z.string().startsWith('/assets/placeholders/').max(200),
  abilities: z.string().max(2000).default(''), notes: z.string().max(2000).default(''),
});
const productUpdate = productInput.omit({ creatorId: true }).partial();
const submissionInput = z.strictObject({
  name: z.string().trim().min(2).max(120), marketId: z.string().min(1).max(40),
  description: z.string().trim().min(10).max(3000), abilities: z.string().trim().min(2).max(2000), notes: z.string().max(2000).default(''),
});
const productInclude = { market: true, creator: { select: { id: true, name: true } }, owner: { select: { id: true, name: true } }, listing: true, _count: { select: { likes: true, reviews: true, wishlists: true } } } as const;

function ok<T>(data: T, meta?: Record<string, unknown>) { return meta ? { data, meta } : { data }; }
export async function createApp(db: Database, options: { config?: AuthConfig; mail?: MailAdapter } = {}) {
  const config = options.config ?? authConfig();
  const mail = options.mail ?? (config.production && config.mail ? new HttpMailAdapter(config.mail) : config.production ? undefined : new TerminalMailAdapter());
  if (!mail) throw new Error('Production email delivery is not configured');
  const auth = createAuthResolver(db);
  const app = Fastify({ logger: false, bodyLimit: 16 * 1024, trustProxy: false });
  await app.register(cookie);
  await app.register(rateLimit, { max: 120, timeWindow: '1 minute' });
  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('Cache-Control', 'no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('X-Frame-Options', 'DENY');
    return payload;
  });
  app.addHook('onRequest', async (request) => {
    if (!config.production && !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.ip)) throw new ApiError(403, 'LOCAL_ONLY', 'This demo API accepts localhost requests only');
    if (config.production && !request.ip) throw new ApiError(403, 'REQUEST_INVALID', 'Request could not be validated');
    if (request.headers.origin && request.headers.origin !== config.origin) throw new ApiError(403, 'ORIGIN_INVALID', 'Cross-origin request denied');
    if (request.headers['sec-fetch-site'] === 'cross-site') throw new ApiError(403, 'ORIGIN_INVALID', 'Cross-site request denied');
  });
  const publicAuthMutations = new Set(['/api/v1/auth/register', '/api/v1/auth/login', '/api/v1/auth/forgot-password', '/api/v1/auth/reset-password', '/api/v1/auth/verify-email']);
  app.addHook('preHandler', async (request) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method) && !publicAuthMutations.has(request.routeOptions.url ?? '')) {
      await auth.requireCsrf(request);
    }
  });
  app.setErrorHandler((error, _request, reply) => {
    const mapped = mapError(error);
    if (mapped.status === 500) app.log.error(error);
    reply.code(mapped.status).send({ data: null, error: { code: mapped.code, message: mapped.message, ...(mapped.details ? { details: mapped.details } : {}) } });
  });
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ data: null, error: { code: 'NOT_FOUND', message: 'Endpoint not found' } }));

  async function actor(request: FastifyRequest) {
    return (await auth.requireSession(request)).user;
  }
  async function admin(request: FastifyRequest) {
    const user = await actor(request);
    if (user.role !== 'ADMIN') forbidden();
    return user;
  }
  async function verifiedAdmin(request: FastifyRequest) {
    const user = await admin(request);
    const credential = await db.userCredential.findUnique({ where: { userId: user.id }, select: { emailVerifiedAt: true } });
    if (!credential?.emailVerifiedAt) throw new ApiError(403, 'EMAIL_VERIFICATION_REQUIRED', 'Verify your email before changing listings');
    return user;
  }
  async function moderator(request: FastifyRequest) {
    const user = await actor(request);
    if (!['ADMIN', 'MODERATOR'].includes(user.role)) forbidden();
    return user;
  }
  async function product(id: string) {
    const found = await db.product.findUnique({ where: { id }, include: productInclude });
    if (!found || found.status !== 'ACTIVE') notFound('Product');
    return found;
  }
  async function ensureProduct(id: string) {
    if (!(await db.product.findUnique({ where: { id, status: 'ACTIVE' }, select: { id: true } }))) notFound('Product');
  }

  app.get('/health', async () => {
    try {
      await db.$queryRaw`SELECT 1`;
    } catch (error) {
      const allowedCategories = new Set([
        'PrismaClientKnownRequestError', 'PrismaClientUnknownRequestError',
        'PrismaClientInitializationError', 'PrismaClientRustPanicError',
        'PrismaClientValidationError', 'DatabaseError',
      ]);
      const category = error instanceof Error && allowedCategories.has(error.name) ? error.name : 'UnknownDatabaseError';
      const rawCode = error && typeof error === 'object'
        ? ('code' in error ? error.code : 'errorCode' in error ? error.errorCode : undefined)
        : undefined;
      const code = typeof rawCode === 'string' && /^(?:P\d{4}|[0-9A-Z]{5})$/.test(rawCode) ? rawCode : 'UNAVAILABLE';
      const rawSqlstate = error && typeof error === 'object' && 'meta' in error
        && error.meta && typeof error.meta === 'object' && 'code' in error.meta
        ? error.meta.code : undefined;
      const sqlstate = typeof rawSqlstate === 'string' && /^[0-9A-Z]{5}$/.test(rawSqlstate) ? rawSqlstate : 'unavailable';
      console.error('health_database_check_failed', { category, code, sqlstate });
      throw error;
    }
    return ok({ status: 'ok', database: 'ok' });
  });
  app.get('/openapi.json', async () => openapi);
  app.get('/demo-users', async () => ok(await db.user.findMany({ where: { kind: 'DEMO' }, select: { id: true, name: true, role: true }, orderBy: { id: 'asc' } })));
  app.get('/markets', async () => ok(await db.market.findMany({ include: { _count: { select: { products: true } } }, orderBy: { id: 'asc' } })));
  app.get('/markets/:id', async (request) => {
    const { id } = idParam.parse(request.params);
    const found = await db.market.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
    if (!found) notFound('Market');
    return ok(found);
  });
  app.post('/admin/markets', async (request, reply) => {
    const user = await admin(request); const body = marketInput.parse(request.body);
    const created = await db.$transaction(async (tx) => {
      const market = await tx.market.create({ data: body });
      await tx.adminAuditLog.create({ data: { adminId: user.id, action: 'CREATE_MARKET', targetId: market.id } });
      return market;
    });
    return reply.code(201).send(ok(created));
  });
  app.patch('/admin/markets/:id', async (request) => {
    const user = await admin(request); const { id } = idParam.parse(request.params);
    const body = marketInput.omit({ id: true }).partial().refine((value) => Object.keys(value).length > 0).parse(request.body);
    return ok(await db.$transaction(async (tx) => {
      const market = await tx.market.update({ where: { id }, data: body });
      await tx.adminAuditLog.create({ data: { adminId: user.id, action: 'UPDATE_MARKET', targetId: id } });
      return market;
    }));
  });
  app.delete('/admin/markets/:id', async (request) => {
    const user = await admin(request); const { id } = idParam.parse(request.params);
    return ok(await db.$transaction(async (tx) => {
      const market = await tx.market.delete({ where: { id } });
      await tx.adminAuditLog.create({ data: { adminId: user.id, action: 'DELETE_MARKET', targetId: id } });
      return market;
    }));
  });

  app.get('/products', async (request) => {
    const query = pageQuery.extend({
      q: z.string().trim().max(100).optional(), marketId: z.string().max(40).optional(), rarity: z.enum(['Uncommon', 'Rare', 'Legendary', 'Mythic']).optional(),
      listed: z.enum(['true', 'false']).optional(), ownerId: z.string().max(100).optional(),
      sort: z.enum(['newest', 'name', 'price_asc', 'price_desc', 'likes']).default('newest'),
    }).parse(request.query);
    const where: Prisma.ProductWhereInput = { status: 'ACTIVE', ...(query.marketId ? { marketId: query.marketId } : {}), ...(query.rarity ? { rarity: query.rarity } : {}), ...(query.ownerId ? { ownerId: query.ownerId } : {}),
      ...(query.q ? { OR: [{ name: { contains: query.q } }, { description: { contains: query.q } }] } : {}),
      ...(query.listed ? { listing: query.listed === 'true' ? { is: { status: 'ACTIVE' } } : { isNot: { status: 'ACTIVE' } } } : {}),
    };
    const orderBy: Prisma.ProductOrderByWithRelationInput = query.sort === 'name' ? { name: 'asc' } : query.sort === 'price_asc' ? { listing: { price: 'asc' } } : query.sort === 'price_desc' ? { listing: { price: 'desc' } } : query.sort === 'likes' ? { likes: { _count: 'desc' } } : { createdAt: 'desc' };
    const [total, items] = await db.$transaction([
      db.product.count({ where }), db.product.findMany({ where, include: productInclude, orderBy, skip: (query.page - 1) * query.limit, take: query.limit }),
    ]);
    return ok(items, { total, page: query.page, limit: query.limit });
  });
  app.get('/products/:id', async (request) => ok(await product(idParam.parse(request.params).id)));
  app.get('/products/:id/ownership', async (request) => {
    const { id } = idParam.parse(request.params); await ensureProduct(id);
    return ok(await db.ownershipEvent.findMany({ where: { productId: id }, orderBy: { createdAt: 'asc' } }));
  });
  app.get('/rankings', async (request) => {
    const { limit } = z.strictObject({ limit: z.coerce.number().int().min(1).max(50).default(10) }).parse(request.query);
    return ok(await db.product.findMany({ where: { status: 'ACTIVE' }, include: productInclude, orderBy: [{ likes: { _count: 'desc' } }, { createdAt: 'asc' }], take: limit }));
  });
  app.post('/admin/products', async (request, reply) => {
    const user = await admin(request); const body = productInput.parse(request.body);
    const id = `OVL-${crypto.randomUUID()}`;
    const created = await db.$transaction(async (tx) => {
      const result = await tx.product.create({ data: { ...body, id, ownerId: body.creatorId } });
      await tx.ownershipEvent.create({ data: { productId: id, toUserId: body.creatorId } });
      await tx.adminAuditLog.create({ data: { adminId: user.id, action: 'CREATE_PRODUCT', targetId: id } });
      return result;
    });
    return reply.code(201).send(ok(created));
  });
  app.patch('/admin/products/:id', async (request) => {
    const user = await admin(request); const { id } = idParam.parse(request.params);
    const body = productUpdate.refine((value) => Object.keys(value).length > 0).parse(request.body);
    return ok(await db.$transaction(async (tx) => {
      const found = await tx.product.update({ where: { id, status: 'ACTIVE' }, data: body });
      await tx.adminAuditLog.create({ data: { adminId: user.id, action: 'UPDATE_PRODUCT', targetId: id } });
      return found;
    }));
  });
  app.delete('/admin/products/:id', async (request) => {
    const user = await verifiedAdmin(request); const { id } = idParam.parse(request.params);
    return ok(await db.$transaction(async (tx) => {
      const found = await tx.product.update({ where: { id, status: 'ACTIVE' }, data: { status: 'ARCHIVED' } });
      await tx.listing.updateMany({ where: { productId: id, status: 'ACTIVE' }, data: { status: 'CANCELLED' } });
      await tx.adminAuditLog.create({ data: { adminId: user.id, action: 'ARCHIVE_PRODUCT', targetId: id } });
      return found;
    }));
  });
  app.delete('/admin/products/:id/listing', async (request) => {
    const user = await verifiedAdmin(request); const { id } = idParam.parse(request.params);
    return ok(await db.$transaction(async (tx) => {
      const changed = await tx.listing.updateMany({ where: { productId: id, status: 'ACTIVE' }, data: { status: 'CANCELLED' } });
      if (!changed.count) conflict('No active listing');
      await tx.adminAuditLog.create({ data: { adminId: user.id, action: 'REMOVE_LISTING', targetId: id } });
      return { removed: true };
    }));
  });

  app.get('/users/:id/collection', async (request) => {
    const { id } = idParam.parse(request.params);
    const target = await db.user.findUnique({ where: { id }, include: { profile: true } });
    if (!target || target.status !== 'ACTIVE') notFound('User');
    if (target.kind === 'REGISTERED' && target.profile?.visibility !== 'PUBLIC') {
      const viewer = await auth.requireSession(request).catch(() => null);
      if (viewer?.user.id !== id && viewer?.user.role !== 'ADMIN') notFound('User');
    }
    return ok(await db.product.findMany({ where: { ownerId: id, status: 'ACTIVE' }, include: productInclude, orderBy: { createdAt: 'desc' } }));
  });
  app.get('/creators/:id', async (request) => {
    const { id } = idParam.parse(request.params);
    const creator = await db.user.findUnique({ where: { id }, include: { profile: true } });
    if (!creator || creator.status !== 'ACTIVE') notFound('Creator');
    if (creator.kind === 'REGISTERED' && creator.profile?.visibility !== 'PUBLIC') {
      const viewer = await auth.requireSession(request).catch(() => null);
      if (viewer?.user.id !== id && viewer?.user.role !== 'ADMIN') notFound('Creator');
    }
    const [created, owned, followers] = await db.$transaction([
      db.product.count({ where: { creatorId: id, status: 'ACTIVE' } }),
      db.product.count({ where: { ownerId: id, status: 'ACTIVE' } }), db.follow.count({ where: { creatorId: id } }),
    ]);
    return ok({ id, name: creator.name, bio: creator.profile?.bio ?? '', statistics: { created, owned, followers } });
  });
  app.get('/me/wallet', async (request) => {
    const user = await actor(request);
    return ok(await db.wallet.findUniqueOrThrow({ where: { userId: user.id } }));
  });
  app.get('/me/wallet/transactions', async (request) => {
    const user = await actor(request); const { page, limit } = pageQuery.parse(request.query);
    const where = { walletUserId: user.id };
    const [total, entries] = await db.$transaction([db.walletTransaction.count({ where }), db.walletTransaction.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit })]);
    return ok(entries, { total, page, limit });
  });
  app.get('/me/purchases', async (request) => {
    const user = await actor(request); const { page, limit } = pageQuery.parse(request.query);
    const where = { OR: [{ buyerId: user.id }, { sellerId: user.id }] };
    const [total, items] = await db.$transaction([db.purchase.count({ where }), db.purchase.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit })]);
    return ok(items, { total, page, limit });
  });
  app.post('/products/:id/listing', async (request, reply) => {
    const user = await actor(request); const { id } = idParam.parse(request.params);
    const { price } = z.strictObject({ price: z.number().int().min(1).max(1_000_000) }).parse(request.body);
    return reply.code(201).send(ok(await listProduct(db, id, user.id, price)));
  });
  app.delete('/products/:id/listing', async (request) => ok(await cancelListing(db, idParam.parse(request.params).id, (await actor(request)).id)));
  app.post('/products/:id/purchase', async (request, reply) => {
    const user = await actor(request); const { id } = idParam.parse(request.params);
    z.strictObject({}).parse(request.body ?? {});
    return reply.code(201).send(ok(await purchaseProduct(db, id, user.id)));
  });

  app.post('/submissions', async (request, reply) => {
    const user = await actor(request); const body = submissionInput.parse(request.body);
    if (!(await db.market.findUnique({ where: { id: body.marketId }, select: { id: true } }))) notFound('Market');
    return reply.code(201).send(ok(await db.submission.create({ data: { ...body, submitterId: user.id } })));
  });
  app.get('/me/submissions', async (request) => ok(await db.submission.findMany({ where: { submitterId: (await actor(request)).id }, orderBy: { createdAt: 'desc' } })));
  app.get('/admin/submissions', async (request) => {
    await admin(request); const { page, limit } = pageQuery.parse(request.query);
    const [total, items] = await db.$transaction([db.submission.count(), db.submission.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit })]);
    return ok(items, { total, page, limit });
  });
  app.post('/admin/submissions/:id/approve', async (request) => ok(await reviewSubmission(db, idParam.parse(request.params).id, (await admin(request)).id, 'APPROVED')));
  app.post('/admin/submissions/:id/reject', async (request) => ok(await reviewSubmission(db, idParam.parse(request.params).id, (await admin(request)).id, 'REJECTED')));

  app.get('/me/wishlist', async (request) => ok(await db.wishlist.findMany({ where: { userId: (await actor(request)).id }, include: { product: { include: productInclude } }, orderBy: { createdAt: 'desc' } })));
  app.get('/me/likes', async (request) => ok(await db.like.findMany({ where: { userId: (await actor(request)).id }, select: { productId: true } })));
  app.put('/me/wishlist/:productId', async (request) => {
    const user = await actor(request); const { productId } = productParam.parse(request.params); await ensureProduct(productId);
    return ok(await db.wishlist.upsert({ where: { userId_productId: { userId: user.id, productId } }, create: { userId: user.id, productId }, update: {} }));
  });
  app.delete('/me/wishlist/:productId', async (request) => {
    const user = await actor(request); const { productId } = productParam.parse(request.params);
    await db.wishlist.deleteMany({ where: { userId: user.id, productId } }); return ok({ removed: true });
  });
  app.put('/products/:id/like', async (request) => {
    const user = await actor(request); const { id } = idParam.parse(request.params); await ensureProduct(id);
    return ok(await db.like.upsert({ where: { userId_productId: { userId: user.id, productId: id } }, create: { userId: user.id, productId: id }, update: {} }));
  });
  app.delete('/products/:id/like', async (request) => {
    const user = await actor(request); const { id } = idParam.parse(request.params);
    await db.like.deleteMany({ where: { userId: user.id, productId: id } }); return ok({ removed: true });
  });
  app.get('/products/:id/reviews', async (request) => {
    const { id } = idParam.parse(request.params); await ensureProduct(id);
    return ok(await db.review.findMany({ where: { productId: id }, include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' } }));
  });
  app.put('/products/:id/review', async (request) => {
    const user = await actor(request); const { id } = idParam.parse(request.params); await ensureProduct(id);
    const body = z.strictObject({ rating: z.number().int().min(1).max(5), text: z.string().trim().min(2).max(2000) }).parse(request.body);
    return ok(await db.review.upsert({ where: { userId_productId: { userId: user.id, productId: id } }, create: { ...body, userId: user.id, productId: id }, update: body }));
  });
  app.delete('/products/:id/review', async (request) => {
    const user = await actor(request); const { id } = idParam.parse(request.params);
    await db.review.deleteMany({ where: { userId: user.id, productId: id } }); return ok({ removed: true });
  });
  app.get('/me/following', async (request) => ok(await db.follow.findMany({ where: { followerId: (await actor(request)).id }, include: { creator: { select: { id: true, name: true } } } })));
  app.put('/creators/:id/follow', async (request) => {
    const user = await actor(request); const { id } = idParam.parse(request.params);
    if (id === user.id) conflict('Cannot follow yourself');
    const creator = await db.user.findUnique({ where: { id }, include: { profile: true } });
    if (!creator || creator.status !== 'ACTIVE' || (creator.kind === 'REGISTERED' && creator.profile?.visibility !== 'PUBLIC')) notFound('Creator');
    return ok(await db.follow.upsert({ where: { followerId_creatorId: { followerId: user.id, creatorId: id } }, create: { followerId: user.id, creatorId: id }, update: {} }));
  });
  app.delete('/creators/:id/follow', async (request) => {
    const user = await actor(request); const { id } = idParam.parse(request.params);
    await db.follow.deleteMany({ where: { followerId: user.id, creatorId: id } }); return ok({ removed: true });
  });
  app.post('/products/:id/reports', async (request, reply) => {
    const user = await actor(request); const { id } = idParam.parse(request.params); await ensureProduct(id);
    const { reason } = z.strictObject({ reason: z.string().trim().min(10).max(1000) }).parse(request.body);
    return reply.code(201).send(ok(await db.report.create({ data: { productId: id, reporterId: user.id, reason } })));
  });

  app.get('/admin/overview', async (request) => {
    await admin(request);
    const [users, markets, products, activeListings, pendingSubmissions, openReports, purchases] = await db.$transaction([
      db.user.count(), db.market.count(), db.product.count({ where: { status: 'ACTIVE' } }), db.listing.count({ where: { status: 'ACTIVE' } }),
      db.submission.count({ where: { status: 'PENDING' } }), db.report.count({ where: { status: 'OPEN' } }), db.purchase.count(),
    ]);
    return ok({ users, markets, products, activeListings, pendingSubmissions, openReports, purchases });
  });
  app.get('/admin/users', async (request) => { await admin(request); return ok(await db.user.findMany({ select: { id: true, name: true, role: true, wallet: true } })); });
  app.get('/admin/purchases', async (request) => {
    await admin(request); const { page, limit } = pageQuery.parse(request.query);
    const [total, items] = await db.$transaction([db.purchase.count(), db.purchase.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit })]);
    return ok(items, { total, page, limit });
  });
  app.get('/admin/reports', async (request) => {
    await moderator(request); const { page, limit, status } = pageQuery.extend({ status: z.enum(['OPEN', 'RESOLVED']).optional() }).parse(request.query);
    const where = status ? { status } : {};
    const [total, items] = await db.$transaction([db.report.count({ where }), db.report.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit })]);
    return ok(items, { total, page, limit });
  });
  app.post('/admin/reports/:id/resolve', async (request) => {
    const user = await moderator(request); const { id } = idParam.parse(request.params);
    return ok(await db.$transaction(async (tx) => {
      const changed = await tx.report.updateMany({ where: { id, status: 'OPEN' }, data: { status: 'RESOLVED', resolverId: user.id, resolvedAt: new Date() } });
      if (!changed.count) conflict('Report is not open');
      await tx.adminAuditLog.create({ data: { adminId: user.id, action: 'RESOLVE_REPORT', targetId: id } });
      return tx.report.findUniqueOrThrow({ where: { id } });
    }));
  });
  app.get('/admin/audit-logs', async (request) => {
    await admin(request); const { page, limit } = pageQuery.parse(request.query);
    const [total, items] = await db.$transaction([db.adminAuditLog.count(), db.adminAuditLog.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit })]);
    return ok(items, { total, page, limit });
  });
  await app.register(async (v1) => {
    await registerAuthRoutes(v1, db, config, mail, auth);
    await registerUserRoutes(v1, db, auth);
    await registerAdminWalletRoutes(v1, db, auth);
    v1.post('/products/:id/purchase', async (request, reply) => {
      const user = await actor(request); const { id } = idParam.parse(request.params);
      z.strictObject({}).parse(request.body ?? {});
      return reply.code(201).send(ok(await purchaseProduct(db, id, user.id)));
    });
    v1.post('/products/:id/listing', async (request, reply) => {
      const user = await actor(request); const { id } = idParam.parse(request.params);
      const { price } = z.strictObject({ price: z.number().int().min(1).max(1_000_000) }).parse(request.body);
      return reply.code(201).send(ok(await listProduct(db, id, user.id, price)));
    });
    v1.delete('/products/:id/listing', async (request) => ok(await cancelListing(db, idParam.parse(request.params).id, (await actor(request)).id)));
  }, { prefix: '/api/v1' });
  return app;
}
