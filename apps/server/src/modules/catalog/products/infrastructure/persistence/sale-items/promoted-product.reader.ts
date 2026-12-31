import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  ICataloguedProduct,
  IPhotographedFilter,
  IPhotographedProduct,
  IPromotedProductReader,
} from '../../../application/sale-items/promoted-product.reader.interface.js';
import { ProductImageModel } from '../products/product-image.model.js';
import { ProductModel } from '../products/product.model.js';

const SELLABLE = {
  kind: 'model',
  isArchived: false,
  inventoryStatus: 'available',
  listingStatus: 'published',
  catalogCanonicalId: null,
};

@Injectable()
export class PromotedProductReader implements IPromotedProductReader {
  async listPhotographed(
    { ids, skus, isSellable }: IPhotographedFilter,
    transaction?: ITransaction,
  ): Promise<IPhotographedProduct[]> {
    const inTransaction = { transaction: transaction ? toSequelizeTransaction(transaction) : null };
    const rows = await ProductModel.findAll({
      where: { ...(ids && { id: [...ids] }), ...(skus && { sku: [...skus] }), ...(isSellable && SELLABLE) },
      order: [
        ['name', 'ASC'],
        ['id', 'ASC'],
      ],
      ...inTransaction,
    });
    const images = await ProductImageModel.findAll({
      where: { productId: rows.map(({ id }) => id as number) },
      order: [
        ['sortOrder', 'ASC'],
        ['id', 'ASC'],
      ],
      ...inTransaction,
    });
    return rows.map((row) => ({
      id: row.id as number,
      sku: row.sku,
      name: row.name,
      itemType: row.itemTypeKey,
      listPriceVnd: row.priceVnd,
      imageUrl: row.imageUrl,
      images: images.filter(({ productId }) => productId === row.id).map(({ id, url }) => ({ id: id as number, url })),
      partnerId: row.partnerId,
      isListed: !row.isArchived && row.listingStatus === 'published',
    }));
  }

  async listCatalogued(transaction: ITransaction): Promise<ICataloguedProduct[]> {
    const rows = await ProductModel.findAll({
      attributes: ['id', 'sku', 'partnerId', 'categoryId', 'priceVnd', 'importPriceVnd', 'isArchived', 'createdAt'],
      where: { kind: 'model' },
      order: [['id', 'ASC']],
      transaction: toSequelizeTransaction(transaction),
    });
    return rows.map((row) => ({
      id: row.id as number,
      sku: row.sku,
      partnerId: row.partnerId,
      categoryId: row.categoryId,
      listPriceVnd: row.priceVnd,
      importPriceVnd: row.importPriceVnd,
      isArchived: row.isArchived,
      createdAt: row.createdAt as Date,
    }));
  }
}
