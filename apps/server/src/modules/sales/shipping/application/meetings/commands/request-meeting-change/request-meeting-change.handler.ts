import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { meetingChangeRequestedEvent } from '#events/shipping.events.js';
import { DEFAULT_LEAD_HOURS } from '../../../../domain/settings/delivery-setup.js';
import { DELIVERY_SETTINGS, type IDeliverySettings } from '../../../settings/ports/delivery-settings.interface.js';
import { MeetingKeeper } from '../../services/meeting.keeper.js';
import { RequestMeetingChangeCommand } from './request-meeting-change.command.js';

@CommandHandler(RequestMeetingChangeCommand)
export class RequestMeetingChangeHandler implements ICommandHandler<RequestMeetingChangeCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(DELIVERY_SETTINGS) private readonly settings: IDeliverySettings,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly keeper: MeetingKeeper,
  ) {}

  async execute({ orderId, customerUserId, wish }: RequestMeetingChangeCommand): Promise<void> {
    const leadHours = (await this.settings.findShowroom())?.leadHours ?? DEFAULT_LEAD_HOURS;
    await this.unitOfWork.run(async (transaction) => {
      const { meeting } = await this.keeper.lock(orderId, customerUserId, transaction);
      meeting.requestChange(wish, leadHours, customerUserId, new Date());
      await this.keeper.save(orderId, meeting, transaction);
      const { date, slot } = wish;
      await this.events.publish([meetingChangeRequestedEvent.of({ orderId, date, slot })], { transaction });
    });
  }
}
