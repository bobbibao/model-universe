import { Command } from '@nestjs/cqrs';
import type { IStockReceipt } from '../../services/stock.receiver.js';

/** Answers with the id of the receipt; the same key of the same person is the same receipt. */
export class ReceiveStockCommand extends Command<number> {
  constructor(
    readonly receipt: IStockReceipt,
    readonly createdByUserId: number,
    readonly requestKey: string,
  ) {
    super();
  }
}
