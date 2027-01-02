import { Command } from '@nestjs/cqrs';

/** The shop agrees that something is wrong, and the customer gets a code. It promises no money. */
export class ConfirmComplaintCommand extends Command<void> {
  constructor(
    readonly returnId: number,
    readonly adminUserId: number,
  ) {
    super();
  }
}
