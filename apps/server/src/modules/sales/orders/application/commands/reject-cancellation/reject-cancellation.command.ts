import { Command } from '@nestjs/cqrs';

/** An admin turns down a customer's request and says why; accepting it is cancelling the order. */
export class RejectCancellationCommand extends Command<void> {
  constructor(
    readonly orderId: number,
    readonly staffUserId: number,
    readonly note: string,
  ) {
    super();
  }
}
