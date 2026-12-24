import { Command } from '@nestjs/cqrs';

/** The customer keeps the goods held instead, as long as staff did not confirm the delivery. */
export class WithdrawDeliveryRequestCommand extends Command<void> {
  constructor(
    readonly holdId: number,
    readonly customerUserId: number,
  ) {
    super();
  }
}
