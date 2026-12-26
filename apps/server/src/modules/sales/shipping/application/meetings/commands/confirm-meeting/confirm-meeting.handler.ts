import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { meetingConfirmedEvent } from '#events/shipping.events.js';
import { MeetingKeeper } from '../../services/meeting.keeper.js';
import { ConfirmMeetingCommand } from './confirm-meeting.command.js';

@CommandHandler(ConfirmMeetingCommand)
export class ConfirmMeetingHandler implements ICommandHandler<ConfirmMeetingCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly keeper: MeetingKeeper,
  ) {}

  execute({ orderId, address, appointment, staffUserId }: ConfirmMeetingCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const { order, meeting } = await this.keeper.lock(orderId, null, transaction);
      if (order.prepaidVnd === 0 || order.prepaidVnd < order.upfrontDueVnd)
        throw new ConflictError('The upfront payment has not arrived yet.', { reason: 'PREPAYMENT_REQUIRED' });
      meeting.confirm(address, appointment, staffUserId, new Date());
      await this.keeper.save(orderId, meeting, transaction);
      const event = meetingConfirmedEvent.of({ orderId, address, at: appointment.toISOString() });
      await this.events.publish([event], { transaction });
    });
  }
}
