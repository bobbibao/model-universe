import { Command } from '@nestjs/cqrs';

export interface IConfirmedOrders {
  readonly confirmed: readonly number[];
  readonly refused: readonly { readonly id: number; readonly reason: string }[];
}

/** Staff accept orders. Each stands for itself: one that cannot be confirmed does not stop the others. */
export class ConfirmOrdersCommand extends Command<IConfirmedOrders> {
  constructor(
    readonly orderIds: readonly number[],
    readonly staffUserId: number,
  ) {
    super();
  }
}
