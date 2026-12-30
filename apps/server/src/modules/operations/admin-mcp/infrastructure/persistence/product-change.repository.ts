import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IProductChangeRepository } from '../../application/ports/product-change.repository.interface.js';
import type { INewProductChange, IProductChange } from '../../domain/product-change.js';
import { ProductChangeModel } from './product-change.model.js';

/** Namespace of the advisory locks on the keys of applications. */
const KEY_LOCKS = 20261229;

const toChange = (row: ProductChangeModel): IProductChange => ({
  ...{ id: row.id as number, connectionId: row.connectionId, application: row.application, userId: row.userId },
  ...{ requestKey: row.requestKey, requestDigest: row.requestDigest, kind: row.kind, productId: row.productId },
  ...{ before: row.before, after: row.after, contentVersion: row.contentVersion, undoesId: row.undoesId },
  createdAt: row.createdAt,
});

@Injectable()
export class ProductChangeRepository implements IProductChangeRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async lockKey(connectionId: number, requestKey: string, transaction: ITransaction): Promise<void> {
    await this.sequelize.query('SELECT pg_advisory_xact_lock(:namespace, hashtext(:key))', {
      replacements: { namespace: KEY_LOCKS, key: `${connectionId}:${requestKey}` },
      type: QueryTypes.SELECT,
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async findByKey(
    connectionId: number,
    requestKey: string,
    transaction?: ITransaction,
  ): Promise<IProductChange | null> {
    const row = await ProductChangeModel.findOne({
      where: { connectionId, requestKey },
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return row && toChange(row);
  }

  async findRecordedPictures(urls: readonly string[]): Promise<ReadonlySet<string>> {
    const rows = await this.sequelize.query<{ url: string }>(
      `SELECT url FROM unnest(ARRAY[:urls]) AS url
        WHERE EXISTS (
          SELECT 1 FROM admin_mcp.product_change AS change
           WHERE url IN (change.before ->> 'imageUrl', change.after ->> 'imageUrl')
              OR change.before -> 'images' @> to_jsonb(url)
              OR change.after -> 'images' @> to_jsonb(url)
        )`,
      { replacements: { urls: [...urls] }, type: QueryTypes.SELECT },
    );
    return new Set(rows.map(({ url }) => url));
  }

  async add(change: INewProductChange, transaction: ITransaction): Promise<IProductChange> {
    return toChange(
      await ProductChangeModel.create({ ...change }, { transaction: toSequelizeTransaction(transaction) }),
    );
  }

  async lock(
    id: number,
    inTransaction: ITransaction,
  ): Promise<{ readonly change: IProductChange; readonly isUndone: boolean } | null> {
    const transaction = toSequelizeTransaction(inTransaction);
    const row = await ProductChangeModel.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!row) return null;
    const undoneBy = await ProductChangeModel.count({ where: { undoesId: id }, transaction });
    return { change: toChange(row), isUndone: undoneBy > 0 };
  }
}
