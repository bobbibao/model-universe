import { Command } from '@nestjs/cqrs';

/** A customer wants to cancel. Without money or a waybill it happens at once, otherwise staff decide. */
export class CancelOwnOrderCommand extends Command<void> {
  constructor(
    readonly orderId: number,
    readonly customerUserId: number,
    readonly stated: { readonly reason: string; readonly note?: string | undefined },
  ) {
    super();
  }
}
