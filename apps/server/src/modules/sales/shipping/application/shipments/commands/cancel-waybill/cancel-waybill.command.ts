import { Command } from '@nestjs/cqrs';

export class CancelWaybillCommand extends Command<void> {
  constructor(
    readonly orderId: number,
    readonly shipmentId: number,
    readonly reason: string,
    readonly staffUserId: number,
  ) {
    super();
  }
}
