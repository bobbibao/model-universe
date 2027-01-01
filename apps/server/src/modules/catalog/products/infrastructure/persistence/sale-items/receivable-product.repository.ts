import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { MediaFacade } from '../../../../media/index.js';
import type {
  IReceivableProductRepository,
  IUnitReceipt,
} from '../../../application/sale-items/receivable-product.repository.interface.js';
import type { IReceivableProduct } from '../../../domain/sale-items/receiving.policy.js';
import { ProductModel } from '../products/product.model.js';

@Injectable()
export class ReceivableProductRepository implements IReceivableProductRepository {
  constructor(private readonly media: MediaFacade) {}

  async lock(productIds: readonly number[], transaction: ITransaction): Promise<IReceivableProduct[]> {
    const inTransaction = toSequelizeTransaction(transaction);
    const rows = await ProductModel.findAll({
      where: { id: { [Op.in]: [...productIds] } },
      order: [['id', 'ASC']],
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return rows.map((row) => ({
      id: row.id as number,
      kind: row.kind,
      sku: row.sku,
      partnerId: row.partnerId,
      modelFamilyId: row.modelFamilyId,
      itemType: row.itemTypeKey,
      hasUploadedPhoto: this.media.isUploadedPicture(row.imageUrl),
      combinationKey: row.combinationKey,
      catalogReviewRequired: row.catalogReviewRequired,
      inventoryStatus: row.inventoryStatus,
      importPriceVnd: row.importPriceVnd,
    }));
  }

  async saveImportPrice(id: number, importPriceVnd: number, transaction: ITransaction): Promise<void> {
    await ProductModel.update({ importPriceVnd }, { where: { id }, transaction: toSequelizeTransaction(transaction) });
  }

  async saveUnitReceipt(
    { productId: id, unitCostVnd, ownershipReference }: IUnitReceipt,
    transaction: ITransaction,
  ): Promise<void> {
    const proof = ownershipReference === null ? {} : { ownershipReference, ownershipVerifiedAt: new Date() };
    await ProductModel.update(
      { importPriceVnd: unitCostVnd, ...proof },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async hasAnyOfSupplier(supplierId: number, transaction: ITransaction): Promise<boolean> {
    const count = await ProductModel.count({
      where: { supplierId },
      transaction: toSequelizeTransaction(transaction),
    });
    return count > 0;
  }
}
