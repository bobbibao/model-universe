import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { claimChangedEvent } from '#events/loyalty.events.js';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError, ConflictError } from '#common/domain/errors.js';
import { MediaFacade } from '../../../../../../catalog/media/index.js';
import type { IClaim } from '../../../../domain/rewards/claim.entity.js';
import { CLAIM_REPOSITORY, type IClaimRepository } from '../../claim.repository.interface.js';
import { UpdateClaimCommand } from './update-claim.command.js';

@CommandHandler(UpdateClaimCommand)
export class UpdateClaimHandler implements ICommandHandler<UpdateClaimCommand> {
  constructor(
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    @Inject(CLAIM_REPOSITORY) private readonly claims: IClaimRepository,
    private readonly media: MediaFacade,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ claimId, userId, update }: UpdateClaimCommand): Promise<IClaim> {
    return this.unitOfWork.run(async (transaction) => {
      const claim = await this.claims.lock(claimId, transaction);
      if (claim?.props.userId !== userId) throw new NotFoundError('The claim was not found.');
      if (update.action === 'cancel' && claim.props.status === 'cancelled') return claim.props;
      if (update.action === 'supplement') {
        claim.assertOpen();
        const subject = { purpose: 'loyalty_claim', recordId: claimId } as const;
        const previous = await this.media.listOf(subject, { transaction });
        const attached = new Set(previous.map((file) => file.id));
        if (claim.props.status === 'submitted' && update.evidenceIds.every((id) => attached.has(id)))
          return claim.props;
        claim.updateByMember(update.action);
        if (update.evidenceIds.some((id) => attached.has(id))) throw new ConflictError('Choose new evidence.');
        await this.media.attach(update.evidenceIds, subject, userId, transaction);
      } else claim.updateByMember(update.action);
      await this.claims.save(claim, transaction);
      const { props } = claim;
      await this.auditLog.record(
        {
          actorUserId: userId,
          action: 'loyalty.updateClaim',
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
