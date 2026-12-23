import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IStockLedger } from '../../application/ports/stock.ledger.interface.js';
import type { IStockMovement } from '../../domain/stock-movement.js';
import { StockMovementModel } from './stock-movement.model.js';

@Injectable()
export class SequelizeStockLedger implements IStockLedger {
  async record({ cause, ...movement }: IStockMovement, transaction: ITransaction): Promise<void> {
    await StockMovementModel.create(
      { ...movement, cause: cause.type, causeId: cause.id },
      { transaction: toSequelizeTransaction(transaction) },
    );
  }
}
