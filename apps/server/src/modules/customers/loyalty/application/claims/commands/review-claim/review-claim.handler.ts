import { earnedPoints } from '@mu/domain';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import type { Claim, IClaim } from '../../../../domain/claims/claim.entity.js';
import { CLAIM_REPOSITORY, type IClaimRepository } from '../../ports/claim.repository.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../../../points/ports/point-ledger.interface.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../../points/ports/purchase-records.interface.js';
import { requirePointsPolicy } from '../../../points/services/require-points-policy.js';
import { ReviewClaimCommand } from './review-claim.command.js';

@CommandHandler(ReviewClaimCommand)
export class ReviewClaimHandler implements ICommandHandler<ReviewClaimCommand> {
  constructor(
    @Inject(CLAIM_REPOSITORY) private readonly claims: IClaimRepository,
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    @Inject(PURCHASE_RECORDS) private readonly records: IPurchaseRecords,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ claimId, review, outcome }: ReviewClaimCommand): Promise<IClaim> {
    return this.unitOfWork.run(async (transaction) => {
      const claim = await this.claims.lock(claimId, transaction);
      if (!claim) throw new NotFoundError('The claim was not found.');
      if (outcome.decision === 'rejected') claim.reject(review, new Date());
      else {
        claim.approve(
          review,
          { recognizedVnd: outcome.recognizedVnd, verifiedReference: outcome.verifiedReference },
          new Date(),
        );
        await this.givePoints(claim, outcome, transaction);
      }
      await this.claims.save(claim, transaction);
      const { userId, status, recognizedVnd, verifiedReference } = claim.props;
      await this.auditLog.record(
        {
          actorUserId: review.staffUserId,
          action: 'loyalty.reviewClaim',
          entityType: 'loyalty_claim',
          entityId: claimId,
          details: { userId, status, recognizedVnd, verifiedReference, reason: review.reason },
        },
        transaction,
      );
      return claim.props;
    });
  }

  private async givePoints(
    { props: { id, userId, reviewReason, reviewedByUserId } }: Claim,
    { recognizedVnd, verifiedReference }: Extract<ReviewClaimCommand['outcome'], { decision: 'approved' }>,
    transaction: ITransaction,
  ): Promise<void> {
    const policy = await requirePointsPolicy(this.records, transaction);
    if (await this.claims.lockVerifiedReference(verifiedReference, transaction))
      throw new ConflictError('This purchase gave points already.', { reason: 'PURCHASE_REWARDED' });
    await this.ledger.lockMember(userId, transaction);
    const points = earnedPoints(recognizedVnd);
    await this.ledger.add(
      {
        userId,
        actorUserId: reviewedByUserId ?? userId,
        sourceReference: `historical:${verifiedReference}`,
        kind: 'historical',
        balanceDelta: points,
        lifetimeDelta: points,
        usedDelta: 0,
        policyVersion: policy.version,
        reason: reviewReason ?? '',
        details: { claimId: id, recognizedVnd, verifiedReference },
      },
      transaction,
    );
  }
}
