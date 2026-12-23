import { Injectable } from '@nestjs/common';
import { UniqueConstraintError } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IStockLedger } from '../../application/ports/stock.ledger.interface.js';
import type { IStockMovement, IUnitSource } from '../../domain/stock-movement.js';
import { StockMovementModel } from './stock-movement.model.js';

@Injectable()
export class SequelizeStockLedger implements IStockLedger {
  async record({ cause, ...movement }: IStockMovement, transaction: ITransaction): Promise<void> {
    try {
      await StockMovementModel.create(
        { ...movement, cause: cause.type, causeId: cause.id },
        { transaction: toSequelizeTransaction(transaction) },
      );
    } catch (error) {
      if (!(error instanceof UniqueConstraintError)) throw error;
      throw new ConflictError('This unit was moved before.', { reason: 'UNIT_ALREADY_MOVED' });
    }
  }

  async findUnit({ type, id }: IUnitSource, transaction: ITransaction): Promise<number | null> {
    const movement = await StockMovementModel.findOne({
      where: { cause: type, causeId: id },
      transaction: toSequelizeTransaction(transaction),
    });
    return movement?.productId ?? null;
  }
}
