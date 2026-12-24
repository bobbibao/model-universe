import { Command } from '@nestjs/cqrs';

/** Staff accept the delivery request: the hold becomes an order. Safe to repeat. */
export class ConfirmDeliveryCommand extends Command<void> {
  constructor(
    readonly holdId: number,
    readonly staffUserId: number,
  ) {
    super();
  }
}
