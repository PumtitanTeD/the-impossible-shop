import { createHash } from 'node:crypto';
import type { Database } from '../db.js';
import { ApiError, forbidden, notFound } from '../errors.js';

export const adjustmentTypes = [
  'ADMIN_REWARD',
  'ADMIN_COMPENSATION',
  'ADMIN_CREDIT_ADJUSTMENT',
  'ADMIN_DEBIT_ADJUSTMENT',
] as const;

export type AdjustmentType = typeof adjustmentTypes[number];
export type AdjustmentInput = {
  type: AdjustmentType;
  amount: number;
  reason: string;
  referenceId?: string;
};

const MAX_WALLET_DC = 2_147_483_647;
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const isRetryable = (error: unknown) => {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String(error.code) : '';
  const message = 'message' in error ? String(error.message) : '';
  return code === 'P2034' || code === 'SQLITE_BUSY' || /SQLITE_BUSY|database is locked/i.test(message);
};

export const adminWalletTransactionSelect = {
  id: true, walletUserId: true, delta: true, balanceBefore: true, balanceAfter: true,
  kind: true, purchaseId: true, adminActorId: true, reason: true, referenceId: true, createdAt: true,
} as const;

export function toAdjustment(entry: {
  id: string; walletUserId: string; adminActorId: string | null; kind: string; delta: number;
  balanceBefore: number | null; balanceAfter: number; reason: string | null;
  referenceId: string | null; createdAt: Date;
}, replayed = false) {
  return {
    transactionId: entry.id,
    targetUserId: entry.walletUserId,
    adminActorId: entry.adminActorId,
    type: entry.kind,
    amount: Math.abs(entry.delta),
    balanceBefore: entry.balanceBefore,
    balanceAfter: entry.balanceAfter,
    reason: entry.reason,
    referenceId: entry.referenceId,
    createdAt: entry.createdAt,
    replayed,
  };
}

export async function adjustAdminWallet(
  db: Database,
  actorId: string,
  targetUserId: string,
  input: AdjustmentInput,
  idempotencyKey: string,
) {
  const keyHash = hash(idempotencyKey);
  const requestHash = hash(JSON.stringify([actorId, targetUserId, input.type, input.amount, input.reason, input.referenceId ?? null]));
  const replay = async () => {
    const existing = await db.walletTransaction.findUnique({ where: { idempotencyKeyHash: keyHash } });
    if (!existing) return null;
    if (existing.requestHash !== requestHash) throw new ApiError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key was used for a different adjustment');
    return toAdjustment(existing, true);
  };

  for (let attempt = 0; attempt < 5; attempt++) {
    const actor = await db.user.findUnique({ where: { id: actorId }, select: { role: true, kind: true, status: true } });
    if (!actor || actor.role !== 'ADMIN' || actor.kind !== 'REGISTERED' || actor.status !== 'ACTIVE') forbidden();
    const existing = await replay();
    if (existing) return existing;

    try {
      return await db.$transaction(async (tx) => {
        const currentActor = await tx.user.findUnique({ where: { id: actorId }, select: { role: true, kind: true, status: true } });
        if (!currentActor || currentActor.role !== 'ADMIN' || currentActor.kind !== 'REGISTERED' || currentActor.status !== 'ACTIVE') forbidden();
        const alreadyApplied = await tx.walletTransaction.findUnique({ where: { idempotencyKeyHash: keyHash } });
        if (alreadyApplied) {
          if (alreadyApplied.requestHash !== requestHash) throw new ApiError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key was used for a different adjustment');
          return toAdjustment(alreadyApplied, true);
        }
        const target = await tx.user.findUnique({ where: { id: targetUserId }, select: { kind: true, status: true } });
        if (!target) notFound('User');
        if (target.kind !== 'REGISTERED' || target.status !== 'ACTIVE') throw new ApiError(409, 'ACCOUNT_RESTRICTED', 'Only active registered users can receive wallet adjustments');
        const wallet = await tx.wallet.findUnique({ where: { userId: targetUserId } });
        if (!wallet) throw new ApiError(409, 'WALLET_MISSING', 'Target wallet is missing');
        const delta = input.type === 'ADMIN_DEBIT_ADJUSTMENT' ? -input.amount : input.amount;
        const after = wallet.balance + delta;
        if (after < 0) throw new ApiError(409, 'INSUFFICIENT_BALANCE', 'Adjustment would make the wallet negative');
        if (!Number.isSafeInteger(after) || after > MAX_WALLET_DC) throw new ApiError(409, 'BALANCE_LIMIT', 'Adjustment exceeds the wallet limit');
        const changed = await tx.wallet.updateMany({
          where: { userId: targetUserId, balance: wallet.balance },
          data: { balance: after },
        });
        if (changed.count !== 1) throw new ApiError(409, 'WALLET_CHANGED', 'Wallet changed during adjustment');
        const entry = await tx.walletTransaction.create({ data: {
          walletUserId: targetUserId, delta, balanceBefore: wallet.balance, balanceAfter: after,
          kind: input.type, adminActorId: actorId, reason: input.reason,
          referenceId: input.referenceId ?? null, idempotencyKeyHash: keyHash, requestHash,
        } });
        await tx.adminAuditLog.create({ data: {
          adminId: actorId, action: 'ADJUST_WALLET', targetId: targetUserId,
          details: JSON.stringify({ transactionId: entry.id, type: input.type, amount: input.amount,
            balanceBefore: wallet.balance, balanceAfter: after, reason: input.reason, referenceId: input.referenceId ?? null }),
        } });
        return toAdjustment(entry);
      }, { maxWait: 5000, timeout: 10000 });
    } catch (error) {
      const applied = await replay();
      if (applied) return applied;
      if (attempt < 4 && (isRetryable(error) || error instanceof ApiError && error.code === 'WALLET_CHANGED')) continue;
      throw error;
    }
  }
  throw new ApiError(409, 'WALLET_CHANGED', 'Wallet changed during adjustment; retry with the same idempotency key');
}
