import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { claimChangedEvent } from '#events/loyalty.events.js';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { MediaFacade } from '../../../../../../catalog/media/index.js';
import { purchaseReferences, type IClaim } from '../../../../domain/rewards/claim.entity.js';
import { CLAIM_REPOSITORY, type IClaimRepository } from '../../claim.repository.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../../../points/point-ledger.interface.js';
import { SubmitClaimCommand } from './submit-claim.command.js';

@CommandHandler(SubmitClaimCommand)
export class SubmitClaimHandler implements ICommandHandler<SubmitClaimCommand> {
  constructor(
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    @Inject(CLAIM_REPOSITORY) private readonly claims: IClaimRepository,
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    private readonly media: MediaFacade,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute({ claim, evidenceIds }: SubmitClaimCommand): Promise<IClaim> {
    const { userId, transactionReference, transactionDate, claimedVnd } = claim;
    if (transactionDate > new Date())
      throw new InvalidRequestError('Choose the date of the purchase, not a later one.', { reason: 'DATE_IN_FUTURE' });
    return this.unitOfWork.run(async (transaction) => {
      await this.ledger.lockMember(userId, transaction);
      const known = await this.claims.findByReference(userId, transactionReference, transaction);
      if (known) {
        known.assertSame(claimedVnd, transactionDate);
        return known.props;
      }
      if (await this.claims.hasReward(purchaseReferences(claim), transaction))
        throw new ConflictError('The purchase was already credited.', { reason: 'PURCHASE_REWARDED' });
      const { props } = await this.claims.add(claim, transaction);
      const subject = { purpose: 'loyalty_claim', recordId: props.id } as const;
      await this.media.attach(evidenceIds, subject, userId, transaction);
      await this.auditLog.record(
        {
          actorUserId: userId,
          action: 'loyalty.submitClaim',
          entityType: 'loyalty_claim',
          entityId: props.id,
          details: { status: props.status, claimedVnd: props.claimedVnd },
        },
        transaction,
      );
      await this.events.publish(
        [claimChangedEvent.of({ userId, claimId: props.id, status: props.status, points: 0, tier: null })],
        { transaction },
      );
      return props;
    });
  }
}
