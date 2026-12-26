import { Injectable } from '@nestjs/common';
import { QueryTypes, UniqueConstraintError } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IStockLedger } from '../../../application/stock/ports/stock.ledger.interface.js';
import type { IStockMovement, IUnitSource } from '../../../domain/stock/stock-movement.js';
import { StockMovementModel } from './stock-movement.model.js';

@Injectable()
export class SequelizeStockLedger implements IStockLedger {
  constructor(private readonly sequelize: Sequelize) {}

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
    const inTransaction = { transaction: toSequelizeTransaction(transaction) };
    const movement = await StockMovementModel.findOne({ where: { cause: type, causeId: id }, ...inTransaction });
    if (movement) return movement.productId;
    // What came in before the ledger existed is only in this table, which nobody writes any more.
    const [intake] = await this.sequelize.query<{ productId: number }>(
      `SELECT product_id AS "productId" FROM products.catalog_intake
        WHERE source_type = :type AND source_id = :sourceId`,
      { replacements: { type, sourceId: String(id) }, type: QueryTypes.SELECT, ...inTransaction },
    );
    return intake?.productId ?? null;
  }
}
