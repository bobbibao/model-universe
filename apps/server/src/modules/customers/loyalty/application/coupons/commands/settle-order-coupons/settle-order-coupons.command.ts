import { Command } from '@nestjs/cqrs';

/** The member rewards of a completed order are used for good. Safe to repeat. */
export class SettleOrderCouponsCommand extends Command<void> {
  constructor(readonly orderId: number) {
    super();
  }
}
