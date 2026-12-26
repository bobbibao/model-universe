import { Command } from '@nestjs/cqrs';

/** The shop expects the customer at this time. */
export class ConfirmMeetingCommand extends Command<void> {
  constructor(
    readonly orderId: number,
    readonly address: string,
    readonly appointment: Date,
    readonly staffUserId: number,
  ) {
    super();
  }
}
