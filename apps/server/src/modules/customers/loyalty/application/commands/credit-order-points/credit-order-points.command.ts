import { Command } from '@nestjs/cqrs';

/** Brings the points of an order in line with what the customer paid for its goods. Safe to repeat. */
export class CreditOrderPointsCommand extends Command<void> {
  constructor(readonly orderId: number) {
    super();
  }
}
