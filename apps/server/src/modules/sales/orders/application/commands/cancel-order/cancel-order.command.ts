import { Command } from '@nestjs/cqrs';

/** An admin cancels an order, also to accept the request of its customer. */
export class CancelOrderCommand extends Command<void> {
  constructor(
    readonly orderId: number,
    readonly staffUserId: number,
    readonly stated: { readonly reason: string; readonly note?: string | undefined },
  ) {
    super();
  }
}
