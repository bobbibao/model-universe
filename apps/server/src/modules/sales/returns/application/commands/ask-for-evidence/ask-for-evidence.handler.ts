import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { evidenceRequestedEvent } from '#events/returns.events.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../../ports/return.repository.interface.js';
import { ReturnChanger } from '../../services/return.changer.js';
import { AskForEvidenceCommand } from './ask-for-evidence.command.js';

@CommandHandler(AskForEvidenceCommand)
export class AskForEvidenceHandler implements ICommandHandler<AskForEvidenceCommand> {
  constructor(
    private readonly changer: ReturnChanger,
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  execute({ returnId, adminUserId, note }: AskForEvidenceCommand): Promise<void> {
    return this.changer.change(returnId, async (request, _order, transaction) => {
      const { dueAt } = request.askForEvidence(note, new Date());
      const { orderId, customerUserId, resolutionVersion: version } = request.props;
      await this.returns.addEvent(
        { returnId, actorUserId: adminUserId, action: 'evidence_requested', version, note },
        transaction,
      );
      const asked = { returnId, orderId, customerUserId, note, dueAt: dueAt.toISOString() };
      await this.events.publish([evidenceRequestedEvent.of(asked)], { transaction });
    });
  }
}
