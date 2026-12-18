import { createDatabase } from '../src/db.js';
import { assertDatabaseWriteAuthorized } from '../scripts/database-write-guard.mjs';
import markets from '../data/markets.json' with { type: 'json' };
import products from '../data/products.json' with { type: 'json' };

export async function seedDatabase(db = createDatabase()): Promise<void> {
  const users = [
    { id: 'nova', name: 'Nova Vale', role: 'USER', kind: 'DEMO' },
    { id: 'lumi', name: 'Lumi Sol', role: 'USER', kind: 'DEMO' },
    { id: 'orion', name: 'Orion Ash', role: 'USER', kind: 'DEMO' },
    { id: 'admin', name: 'Demo Curator', role: 'ADMIN', kind: 'DEMO' },
  ];
  for (const user of users) {
    await db.user.upsert({ where: { id: user.id }, create: user, update: {} });
    const wallet = await db.wallet.findUnique({ where: { userId: user.id } });
    if (!wallet) {
      await db.$transaction(async (tx) => {
        await tx.wallet.create({ data: { userId: user.id, balance: 10000 } });
        await tx.walletTransaction.create({ data: { walletUserId: user.id, delta: 10000, balanceAfter: 10000, kind: 'SEED_GRANT' } });
      });
    }
  }
  for (const market of markets) {
    await db.market.upsert({ where: { id: market.id }, create: market, update: {} });
  }
  for (const product of products) {
    if (await db.product.findUnique({ where: { id: product.id }, select: { id: true } })) continue;
    await db.$transaction(async (tx) => {
      await tx.product.create({ data: {
        id: product.id, name: product.name, description: product.description,
        marketId: product.market, creatorId: product.creatorId, ownerId: product.ownerId,
        rarity: product.rarity, image: product.image,
      } });
      await tx.ownershipEvent.create({ data: { productId: product.id, toUserId: product.ownerId } });
      if (product.listed) await tx.listing.create({ data: { productId: product.id, sellerId: product.ownerId, price: product.price } });
    });
  }
  const examples = [
    { id: 'seed-review-1', productId: 'OVL-001', userId: 'lumi', rating: 5, text: 'A beautiful impossible compass.' },
    { id: 'seed-review-2', productId: 'OVL-006', userId: 'nova', rating: 4, text: 'The gears tell curious stories.' },
    { id: 'seed-review-3', productId: 'OVL-011', userId: 'orion', rating: 5, text: 'A little universe in my hands.' },
    { id: 'seed-review-4', productId: 'OVL-016', userId: 'lumi', rating: 4, text: 'Feels like tomorrow.' },
  ];
  for (const review of examples) await db.review.upsert({ where: { id: review.id }, create: review, update: {} });
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/prisma/seed.ts')) {
  assertDatabaseWriteAuthorized('seed', 'runtime');
  const db = createDatabase();
  seedDatabase(db).then(() => console.log('Demo seed complete')).finally(() => db.$disconnect());
}
