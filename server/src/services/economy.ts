import type { Database } from '../db.js';
import { Prisma } from '../../generated/postgresql/client.js';
import { ApiError, conflict, notFound } from '../errors.js';

const MAX_WALLET_DC = 2_147_483_647;

async function retryConflict<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await operation(); }
    catch (error) {
      if ((error as { code?: string }).code !== 'P2034' || attempt === 2) throw error;
    }
  }
  throw new Error('Transaction retry exhausted');
}

async function requireVerified(tx: Parameters<Parameters<Database['$transaction']>[0]>[0], userId: string) {
  const credential = await tx.userCredential.findUnique({ where: { userId }, select: { emailVerifiedAt: true } });
  if (!credential?.emailVerifiedAt) throw new ApiError(403, 'EMAIL_VERIFICATION_REQUIRED', 'Verify your email before trading');
}

export function calculateTransfer(buyerBalance: number, sellerBalance: number, price: number) {
  if (![buyerBalance, sellerBalance, price].every(Number.isSafeInteger) || price <= 0 || buyerBalance < 0 || sellerBalance < 0) {
    throw new ApiError(400, 'INVALID_AMOUNT', 'Dream Coin amounts must be positive safe integers');
  }
  if (buyerBalance < price) throw new ApiError(409, 'INSUFFICIENT_BALANCE', 'Not enough Dream Coins');
  if (sellerBalance + price > MAX_WALLET_DC) throw new ApiError(409, 'BALANCE_LIMIT', 'Seller balance would exceed the wallet limit');
  return { buyerBalance: buyerBalance - price, sellerBalance: sellerBalance + price };
}

export async function listProduct(db: Database, productId: string, actorId: string, price: number) {
  return retryConflict(() => db.$transaction(async (tx) => {
    const seller = await tx.user.findUnique({ where: { id: actorId }, select: { status: true, kind: true } });
    if (!seller || seller.status !== 'ACTIVE' || seller.kind !== 'REGISTERED') throw new ApiError(403, 'ACCOUNT_RESTRICTED', 'Account cannot list products');
    await requireVerified(tx, actorId);
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product || product.status !== 'ACTIVE') notFound('Product');
    if (product.ownerId !== actorId) throw new ApiError(403, 'NOT_OWNER', 'Only the current owner can list this product');
    const existing = await tx.listing.findUnique({ where: { productId } });
    if (existing?.status === 'ACTIVE') {
      const changed = await tx.listing.updateMany({ where: { id: existing.id, status: 'ACTIVE', sellerId: actorId, price: existing.price }, data: { price } });
      if (!changed.count) conflict('Listing changed during price update');
      return tx.listing.findUniqueOrThrow({ where: { id: existing.id } });
    }
    return tx.listing.upsert({ where: { productId }, create: { productId, sellerId: actorId, price }, update: { sellerId: actorId, price, status: 'ACTIVE' } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));
}

export async function cancelListing(db: Database, productId: string, actorId: string) {
  return retryConflict(() => db.$transaction(async (tx) => {
    const seller = await tx.user.findUnique({ where: { id: actorId }, select: { status: true, kind: true } });
    if (!seller || seller.status !== 'ACTIVE' || seller.kind !== 'REGISTERED') throw new ApiError(403, 'ACCOUNT_RESTRICTED', 'Account cannot change listings');
    await requireVerified(tx, actorId);
    const changed = await tx.listing.updateMany({ where: { productId, sellerId: actorId, status: 'ACTIVE', product: { ownerId: actorId, status: 'ACTIVE' } }, data: { status: 'CANCELLED' } });
    if (!changed.count) conflict('No active listing owned by this user');
    return tx.listing.findUniqueOrThrow({ where: { productId } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));
}

export async function purchaseProduct(db: Database, productId: string, buyerId: string) {
  return retryConflict(() => db.$transaction(async (tx) => {
    const buyer = await tx.user.findUnique({ where: { id: buyerId }, select: { status: true, kind: true } });
    if (!buyer || buyer.status !== 'ACTIVE' || buyer.kind !== 'REGISTERED') throw new ApiError(403, 'ACCOUNT_RESTRICTED', 'Account cannot purchase products');
    await requireVerified(tx, buyerId);
    const listing = await tx.listing.findUnique({ where: { productId } });
    if (!listing || listing.status !== 'ACTIVE') conflict('Product is not for sale');
    if (listing.sellerId === buyerId) throw new ApiError(403, 'SELF_PURCHASE', 'You cannot buy your own product');
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product || product.status !== 'ACTIVE' || product.ownerId !== listing.sellerId) conflict('Listing and owner do not match');
    const seller = await tx.user.findUnique({ where: { id: listing.sellerId }, select: { status: true, kind: true } });
    if (!seller || seller.status !== 'ACTIVE') conflict('Seller account is not active');
    if (seller.kind === 'REGISTERED') await requireVerified(tx, listing.sellerId);
    const [buyerBefore, sellerBefore] = await Promise.all([
      tx.wallet.findUnique({ where: { userId: buyerId } }),
      tx.wallet.findUnique({ where: { userId: listing.sellerId } }),
    ]);
    if (!buyerBefore || !sellerBefore) conflict('A wallet is missing');
    const expected = calculateTransfer(buyerBefore.balance, sellerBefore.balance, listing.price);
    const claimed = await tx.listing.updateMany({ where: { id: listing.id, status: 'ACTIVE', sellerId: listing.sellerId, price: listing.price }, data: { status: 'SOLD' } });
    if (claimed.count !== 1) conflict('Product has already been sold');
    const debit = await tx.wallet.updateMany({ where: { userId: buyerId, balance: { gte: listing.price } }, data: { balance: { decrement: listing.price } } });
    if (debit.count !== 1) throw new ApiError(409, 'INSUFFICIENT_BALANCE', 'Not enough Dream Coins');
    const buyerWallet = await tx.wallet.findUniqueOrThrow({ where: { userId: buyerId } });
    const sellerWallet = await tx.wallet.update({ where: { userId: listing.sellerId }, data: { balance: { increment: listing.price } } });
    if (buyerWallet.balance !== expected.buyerBalance || sellerWallet.balance !== expected.sellerBalance) conflict('Wallet changed during purchase');
    const ownerChanged = await tx.product.updateMany({ where: { id: productId, ownerId: listing.sellerId, status: 'ACTIVE' }, data: { ownerId: buyerId } });
    if (ownerChanged.count !== 1) conflict('Owner changed during purchase');
    const purchase = await tx.purchase.create({ data: { productId, buyerId, sellerId: listing.sellerId, price: listing.price } });
    await tx.walletTransaction.createMany({ data: [
      { walletUserId: buyerId, delta: -listing.price, balanceAfter: buyerWallet.balance, kind: 'PURCHASE_DEBIT', purchaseId: purchase.id },
      { walletUserId: listing.sellerId, delta: listing.price, balanceAfter: sellerWallet.balance, kind: 'SALE_CREDIT', purchaseId: purchase.id },
    ] });
    await tx.ownershipEvent.create({ data: { productId, fromUserId: listing.sellerId, toUserId: buyerId, purchaseId: purchase.id } });
    return { purchase, buyerBalance: buyerWallet.balance, sellerBalance: sellerWallet.balance };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5000, timeout: 10000 }));
}
