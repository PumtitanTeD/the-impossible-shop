import { randomUUID } from 'node:crypto';
import type { Database } from '../db.js';
import { conflict, notFound } from '../errors.js';

export async function reviewSubmission(db: Database, id: string, adminId: string, decision: 'APPROVED' | 'REJECTED') {
  return db.$transaction(async (tx) => {
    const submission = await tx.submission.findUnique({ where: { id } });
    if (!submission) notFound('Submission');
    if (decision === 'APPROVED') {
      const submitter = await tx.user.findUnique({ where: { id: submission.submitterId }, select: { status: true, kind: true } });
      if (!submitter || submitter.status !== 'ACTIVE' || submitter.kind !== 'REGISTERED') conflict('Submitter account is not active');
    }
    const claimed = await tx.submission.updateMany({ where: { id, status: 'PENDING' }, data: { status: decision, reviewerId: adminId, reviewedAt: new Date() } });
    if (claimed.count !== 1) conflict('Submission has already been reviewed');
    let productId: string | null = null;
    if (decision === 'APPROVED') {
      productId = `OVL-${randomUUID()}`;
      await tx.product.create({ data: {
        id: productId, name: submission.name, description: submission.description,
        marketId: submission.marketId, creatorId: submission.submitterId, ownerId: submission.submitterId,
        rarity: 'Uncommon', image: `/assets/placeholders/${submission.marketId}.svg`,
        abilities: submission.abilities, notes: submission.notes,
      } });
      await tx.ownershipEvent.create({ data: { productId, toUserId: submission.submitterId } });
      await tx.submission.update({ where: { id }, data: { productId } });
    }
    await tx.adminAuditLog.create({ data: { adminId, action: decision === 'APPROVED' ? 'APPROVE_SUBMISSION' : 'REJECT_SUBMISSION', targetId: id, details: productId ?? '' } });
    return tx.submission.findUniqueOrThrow({ where: { id }, include: { product: true } });
  });
}
