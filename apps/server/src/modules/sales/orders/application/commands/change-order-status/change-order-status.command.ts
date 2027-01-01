import { Command } from '@nestjs/cqrs';

/** Staff say that an order without a delivery workflow left the shop or arrived. */
export class ChangeOrderStatusCommand extends Command<void> {
  constructor(
    readonly orderId: number,
    readonly status: 'SHIPPED' | 'DELIVERED',
    readonly staffUserId: number,
  ) {
    super();
  }
}
