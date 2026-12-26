import { Command } from '@nestjs/cqrs';
import type { IStockTransfer } from '../../../../domain/stock/stock-transfer.js';

export class TransferStockCommand extends Command<void> {
  constructor(
    readonly transfer: IStockTransfer,
    readonly transferredByUserId: number,
    readonly requestKey: string,
  ) {
    super();
  }
}
