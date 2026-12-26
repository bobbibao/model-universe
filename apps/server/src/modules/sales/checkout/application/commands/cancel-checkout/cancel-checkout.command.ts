import { Command } from '@nestjs/cqrs';

/** The customer gives up an unpaid checkout. One that ended already stays as it is. */
export class CancelCheckoutCommand extends Command<void> {
  constructor(
    readonly id: number,
    readonly customerUserId: number,
  ) {
    super();
  }
}
