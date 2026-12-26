import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { MeetingKeeper } from '../../services/meeting.keeper.js';
import { ReportMissedMeetingCommand } from './report-missed-meeting.command.js';

@CommandHandler(ReportMissedMeetingCommand)
export class ReportMissedMeetingHandler implements ICommandHandler<ReportMissedMeetingCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly keeper: MeetingKeeper,
  ) {}

  execute({ orderId, reason, staffUserId }: ReportMissedMeetingCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const { meeting } = await this.keeper.lock(orderId, null, transaction);
      meeting.miss(reason, staffUserId, new Date());
      await this.keeper.save(orderId, meeting, transaction);
    });
  }
}
