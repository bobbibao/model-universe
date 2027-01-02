import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { evidenceAddedEvent } from '#events/returns.events.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../../ports/return.repository.interface.js';
import { type IReturnEvidenceStore, RETURN_EVIDENCE_STORE } from '../../ports/return-evidence.store.interface.js';
import { ReturnChanger } from '../../services/return.changer.js';
import { AddEvidenceCommand } from './add-evidence.command.js';

@CommandHandler(AddEvidenceCommand)
export class AddEvidenceHandler implements ICommandHandler<AddEvidenceCommand> {
  constructor(
    private readonly changer: ReturnChanger,
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    @Inject(RETURN_EVIDENCE_STORE) private readonly evidence: IReturnEvidenceStore,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  execute({ returnId, customerUserId, evidenceIds, note }: AddEvidenceCommand): Promise<void> {
    return this.changer.change(
      returnId,
      async (request, _order, transaction) => {
        const now = new Date();
        request.takeEvidence(now);
        await this.evidence.attach(evidenceIds, returnId, customerUserId, transaction);
        const { orderId, resolutionVersion: version } = request.props;
        await this.returns.addEvent(
          { returnId, actorUserId: customerUserId, action: 'evidence_added', version, note: note ?? undefined },
          transaction,
        );
        const added = { returnId, orderId, customerUserId, hasNote: note !== null, addedAt: now.toISOString() };
        await this.events.publish([evidenceAddedEvent.of(added)], { transaction });
      },
      { customerUserId },
    );
  }
}
