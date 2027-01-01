import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { GiftQuantity, IGiftRepository } from '../../application/ports/gift.repository.interface.js';
import type { IGift, IGiftTerms } from '../../domain/gift.policy.js';
import { GiftModel } from './gift.model.js';

/** Always the same, so that two orders never wait for each other's gifts. */
const ORDER: [string, string][] = [['id', 'ASC']];

const toGift = (row: GiftModel): IGift => ({
  id: row.id as number,
  name: row.name,
  imageUrl: row.imageUrl,
  stock: row.stock,
  givenCount: row.givenCount,
  minOrderVnd: row.minOrderVnd,
  productIds: row.productIds,
  itemTypes: row.itemTypes,
  modelKinds: row.modelKinds,
  brandNames: row.brandNames,
  categoryIds: row.categoryIds,
  isPerItem: row.isPerItem,
  isActive: row.isActive,
});
const rowOf = ({ productIds, itemTypes, modelKinds, brandNames, categoryIds, ...terms }: IGiftTerms) => ({
  ...terms,
  productIds: [...productIds],
  itemTypes: [...itemTypes],
  modelKinds: [...modelKinds],
  brandNames: [...brandNames],
  categoryIds: [...categoryIds],
});

const move = async (gifts: readonly GiftQuantity[], direction: 1 | -1, transaction: ITransaction): Promise<void> => {
  for (const { giftId, quantity } of gifts.toSorted((a, b) => a.giftId - b.giftId))
    await GiftModel.increment(
      { stock: direction * quantity, givenCount: -direction * quantity },
      { where: { id: giftId }, transaction: toSequelizeTransaction(transaction) },
    );
};

@Injectable()
export class GiftRepository implements IGiftRepository {
  async list(): Promise<IGift[]> {
    return (await GiftModel.findAll({ order: ORDER })).map(toGift);
  }

  async listActive(): Promise<IGift[]> {
    return (await GiftModel.findAll({ where: { isActive: true }, order: ORDER })).map(toGift);
  }

  async lockActive(transaction: ITransaction): Promise<IGift[]> {
    const inTransaction = toSequelizeTransaction(transaction);
    const lock = inTransaction.LOCK.UPDATE;
    const rows = await GiftModel.findAll({
      where: { isActive: true },
      order: ORDER,
      transaction: inTransaction,
      lock,
    });
    return rows.map(toGift);
  }

  async lock(id: number, transaction: ITransaction): Promise<IGift | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await GiftModel.findByPk(id, { transaction: inTransaction, lock: inTransaction.LOCK.UPDATE });
    return row && toGift(row);
  }

  async add(terms: IGiftTerms, stock: number, transaction: ITransaction): Promise<IGift> {
    const values = { ...rowOf(terms), stock };
    return toGift(await GiftModel.create(values, { transaction: toSequelizeTransaction(transaction) }));
  }

  async change(id: number, terms: IGiftTerms, transaction: ITransaction): Promise<void> {
    await GiftModel.update(rowOf(terms), { where: { id }, transaction: toSequelizeTransaction(transaction) });
  }

  async addStock(id: number, change: number, transaction: ITransaction): Promise<void> {
    await GiftModel.increment({ stock: change }, { where: { id }, transaction: toSequelizeTransaction(transaction) });
  }

  async remove(id: number, transaction: ITransaction): Promise<void> {
    await GiftModel.destroy({ where: { id }, transaction: toSequelizeTransaction(transaction) });
  }

  take(gifts: readonly GiftQuantity[], transaction: ITransaction): Promise<void> {
    return move(gifts, -1, transaction);
  }

  giveBack(gifts: readonly GiftQuantity[], transaction: ITransaction): Promise<void> {
    return move(gifts, 1, transaction);
  }
}
