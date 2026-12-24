import { Command } from '@nestjs/cqrs';

/** The customer did not come, or did not take the goods. */
export class ReportMissedMeetingCommand extends Command<void> {
  constructor(
    readonly orderId: number,
    readonly reason: string,
    readonly staffUserId: number,
  ) {
    super();
  }
}
