import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IListing,
  IListingRating,
  IListingRepository,
} from '../../application/ports/listing.repository.interface.js';
import { isSellable } from '../../domain/listing.policy.js';
import { ProductModel } from './product.model.js';

@Injectable()
export class SequelizeListingRepository implements IListingRepository {
  async findOf(productIds: readonly number[], transaction?: ITransaction): Promise<ReadonlyMap<number, IListing>> {
    const inTransaction = transaction ? { transaction: toSequelizeTransaction(transaction) } : {};
    const asked = await ProductModel.findAll({
      attributes: ['id', 'parentProductId'],
      where: { id: { [Op.in]: [...new Set(productIds)] } },
      ...inTransaction,
    });
    const listingIds = [...new Set(asked.map((unit) => unit.parentProductId ?? (unit.id as number)))];
    const rows = await ProductModel.findAll({
      where: { [Op.or]: [{ id: { [Op.in]: listingIds } }, { parentProductId: { [Op.in]: listingIds } }] },
      order: [['id', 'ASC']],
      ...inTransaction,
    });
    const listings = new Map(
      rows.map((row) => {
        const { slug, name, brandName, imageUrl } = row;
        const id = row.id as number;
        const units = rows.filter((unit) => unit.id === id || unit.parentProductId === id);
        const unitIds = units.map((unit) => unit.id as number);
        return [id, { id, slug, name, brandName, imageUrl, isSellable: isSellable(row), unitIds }];
      }),
    );
    return new Map(
      asked.flatMap((unit) => {
        const listing = listings.get(unit.parentProductId ?? (unit.id as number));
        return listing ? [[unit.id as number, listing]] : [];
      }),
    );
  }

  async saveRating(id: number, rating: IListingRating, transaction: ITransaction): Promise<void> {
    await ProductModel.update({ ...rating }, { where: { id }, transaction: toSequelizeTransaction(transaction) });
  }
}
