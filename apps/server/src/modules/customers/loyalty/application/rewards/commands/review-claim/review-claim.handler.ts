import { earnedPoints, memberTier } from '@mu/domain';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { claimChangedEvent } from '#events/loyalty.events.js';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import {
  websiteOrderIds,
  purchaseReferences,
  type Claim,
  type IClaim,
} from '../../../../domain/rewards/claim.entity.js';
import { CLAIM_REPOSITORY, type IClaimRepository } from '../../claim.repository.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../../../points/point-ledger.interface.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../../points/purchase-records.interface.js';
import { requirePointsPolicy } from '../../../points/require-points-policy.js';
import { type ClaimDecision, ReviewClaimCommand } from './review-claim.command.js';

@CommandHandler(ReviewClaimCommand)
export class ReviewClaimHandler implements ICommandHandler<ReviewClaimCommand> {
  constructor(
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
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
      const { userId } = claim.props;
      if (outcome.decision === 'rejected') claim.reject(review, new Date());
      else if (outcome.decision === 'checking' || outcome.decision === 'needs_evidence')
        claim.requestReview(outcome.decision, review, new Date());
      const credit =
        outcome.decision === 'approved' || outcome.decision === 'corrected'
          ? await this.recordPoints(claim, review, outcome, transaction)
          : { points: 0, tier: null, policyVersion: null };
      if (!credit) return claim.props;
      const { points, tier, policyVersion } = credit;
      await this.claims.save(claim, transaction);
      const { status, recognizedVnd, verifiedReference } = claim.props;
      await this.events.publish([claimChangedEvent.of({ userId, claimId, status: outcome.decision, points, tier })], {
        transaction,
      });
      await this.auditLog.record(
        {
          actorUserId: review.staffUserId,
          action: 'loyalty.reviewClaim',
          entityType: 'loyalty_claim',
          entityId: claimId,
          details: {
            userId,
            status,
            points,
            policyVersion,
            decision: outcome.decision,
            recognizedVnd,
            verifiedReference,
            reason: review.reason,
          },
        },
        transaction,
      );
      return claim.props;
    });
  }

  private async recordPoints(
    claim: Claim,
    review: ReviewClaimCommand['review'],
    outcome: Extract<ClaimDecision, { decision: 'approved' | 'corrected' }>,
    transaction: ITransaction,
  ) {
    const { userId, id: claimId, awardedPoints } = claim.props;
    const { recognizedVnd } = outcome;
    const award = earnedPoints(recognizedVnd);
    const policy = await requirePointsPolicy(this.records, transaction);
    const policyVersion = policy.version;
    await this.ledger.lockMember(userId, transaction);
    let sourceReference: string;
    if (outcome.decision === 'approved') {
      const { verifiedReference } = outcome;
      claim.approve(review, { recognizedVnd, verifiedReference, awardedPoints: award }, new Date());
      const references = [verifiedReference, ...purchaseReferences(claim.props)];
      if (await this.claims.lockVerifiedReference(references, transaction))
        throw new ConflictError('This purchase gave points already.', { reason: 'PURCHASE_REWARDED' });
      if ((await this.records.existingOrderIds(websiteOrderIds(references), transaction)).length)
        throw new ConflictError('The shop recorded this order.', { reason: 'PURCHASE_RECORDED' });
      sourceReference = `historical:${verifiedReference}`;
    } else {
      sourceReference = `claim-correction:${claimId}:${outcome.requestKey}`;
      const existing = await this.ledger.find(sourceReference, transaction);
      if (existing) {
        if (existing.details.recognizedVnd !== recognizedVnd || existing.reason !== review.reason)
          throw new ConflictError('Request key reused.');
        return null;
      }
      claim.correct(review, recognizedVnd, award, new Date());
    }
    const points = award - (awardedPoints ?? 0);
    if (points < 0 && (await this.ledger.availablePoints(userId, transaction)) < -points)
      throw new ConflictError('Not enough points to withdraw.', { reason: 'CLAIM_INSUFFICIENT_POINTS' });
    const lifetime = await this.ledger.lifetimePoints(userId, transaction);
    const next = memberTier(lifetime + points);
    const tier = next.points > memberTier(lifetime).points ? next.name : null;
    const isAdded = await this.ledger.add(
      {
        userId,
        actorUserId: review.staffUserId,
        sourceReference,
        kind: outcome.decision === 'approved' ? 'historical' : 'adjust',
        balanceDelta: points,
        lifetimeDelta: points,
        usedDelta: 0,
        policyVersion,
        reason: review.reason,
        details: { claimId, recognizedVnd, verifiedReference: claim.props.verifiedReference },
      },
      transaction,
    );
    if (!isAdded) throw new ConflictError('Already credited.', { reason: 'PURCHASE_REWARDED' });

    return { points, tier, policyVersion };
  }
}
