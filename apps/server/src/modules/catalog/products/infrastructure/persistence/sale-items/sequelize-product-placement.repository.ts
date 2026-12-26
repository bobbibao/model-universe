import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IProductPlacement,
  IProductPlacementRepository,
  SalesChannel,
} from '../../../application/sale-items/ports/product-placement.repository.interface.js';
import { ProductModel } from '../products/product.model.js';

@Injectable()
export class SequelizeProductPlacementRepository implements IProductPlacementRepository {
  async lockBySku(skus: readonly string[], transaction: ITransaction): Promise<IProductPlacement[]> {
    const inTransaction = toSequelizeTransaction(transaction);
    const rows = await ProductModel.findAll({
      where: { sku: { [Op.in]: [...skus] } },
      // The order in which an order locks them too.
      order: [['id', 'ASC']],
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return rows.map((row) => ({
      id: row.id as number,
      sku: row.sku,
      partnerId: row.partnerId,
      isArchived: row.isArchived,
      inventoryStatus: row.inventoryStatus,
      salesChannel: row.salesChannel as SalesChannel,
    }));
  }

  async save({ id, inventoryStatus, salesChannel }: IProductPlacement, transaction: ITransaction): Promise<void> {
    await ProductModel.update(
      { inventoryStatus, salesChannel },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }
}
