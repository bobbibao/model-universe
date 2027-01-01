import { Command } from '@nestjs/cqrs';

/** The order a hold became was cancelled or completed. Safe to repeat. */
export class FollowOrderCommand extends Command<void> {
  constructor(readonly orderId: number) {
    super();
  }
}
