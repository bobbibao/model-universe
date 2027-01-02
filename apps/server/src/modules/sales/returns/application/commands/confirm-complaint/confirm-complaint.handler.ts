import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { complaintConfirmedEvent } from '#events/returns.events.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../../ports/return.repository.interface.js';
import { ReturnChanger } from '../../services/return.changer.js';
import { ConfirmComplaintCommand } from './confirm-complaint.command.js';

@CommandHandler(ConfirmComplaintCommand)
export class ConfirmComplaintHandler implements ICommandHandler<ConfirmComplaintCommand> {
  constructor(
    private readonly changer: ReturnChanger,
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  execute({ returnId, adminUserId }: ConfirmComplaintCommand): Promise<void> {
    return this.changer.change(returnId, async (request, _order, transaction) => {
      request.confirm(adminUserId, new Date());
      const { orderId, customerUserId, isOpenedByShop, resolutionVersion: version } = request.props;
      await this.returns.addEvent({ returnId, actorUserId: adminUserId, action: 'confirmed', version }, transaction);
      const confirmed = { returnId, orderId, customerUserId, isOpenedByShop };
      await this.events.publish([complaintConfirmedEvent.of(confirmed)], { transaction });
    });
  }
}
