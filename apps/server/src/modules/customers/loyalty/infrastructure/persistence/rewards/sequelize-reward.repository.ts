import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IGift,
  IRewardRepository,
  NewGift,
  NewRedemption,
} from '../../../application/rewards/ports/reward.repository.interface.js';
import { Redemption } from '../../../domain/rewards/redemption.entity.js';
import { LoyaltyGiftModel } from './loyalty-gift.model.js';
import { LoyaltyRedemptionModel } from './loyalty-redemption.model.js';

const toGift = (row: LoyaltyGiftModel): IGift => ({
  id: row.id as number,
  productId: row.productId,
  titleEn: row.titleEn,
  titleVi: row.titleVi,
  pointsCost: row.pointsCost,
  isActive: row.isActive,
});

const toRedemption = (row: LoyaltyRedemptionModel): Redemption =>
  Redemption.restore({
    id: row.id as number,
    userId: row.userId,
    requestKey: row.requestKey,
    rewardKey: row.rewardKey,
    pointsCost: row.pointsCost,
    rewardSnapshot: row.rewardSnapshot,
    couponId: row.couponId,
    giftProductId: row.giftProductId,
    status: row.status,
    shipping: row.shipping,
    fulfillmentReference: row.fulfillmentReference,
    fulfilledByUserId: row.fulfilledByUserId,
    fulfilledAt: row.fulfilledAt,
    createdAt: row.createdAt as Date,
  });

@Injectable()
export class SequelizeRewardRepository implements IRewardRepository {
  async findGift(id: number, transaction: ITransaction): Promise<IGift | null> {
    const row = await LoyaltyGiftModel.findByPk(id, { transaction: toSequelizeTransaction(transaction) });
    return row && toGift(row);
  }

  async listActiveGifts(): Promise<IGift[]> {
    return (await LoyaltyGiftModel.findAll({ where: { isActive: true }, order: [['id', 'ASC']] })).map(toGift);
  }

  async addGift(gift: NewGift, transaction: ITransaction): Promise<IGift> {
    return toGift(await LoyaltyGiftModel.create({ ...gift }, { transaction: toSequelizeTransaction(transaction) }));
  }

  async findRedemption(userId: number, requestKey: string, transaction: ITransaction): Promise<Redemption | null> {
    const row = await LoyaltyRedemptionModel.findOne({
      where: { userId, requestKey },
      transaction: toSequelizeTransaction(transaction),
    });
    return row && toRedemption(row);
  }

  async lockRedemption(id: number, transaction: ITransaction): Promise<Redemption | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await LoyaltyRedemptionModel.findByPk(id, {
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toRedemption(row);
  }

  async addRedemption(redemption: NewRedemption, transaction: ITransaction): Promise<Redemption> {
    return toRedemption(
      await LoyaltyRedemptionModel.create({ ...redemption }, { transaction: toSequelizeTransaction(transaction) }),
    );
  }

  async saveRedemption({ props }: Redemption, transaction: ITransaction): Promise<void> {
    const { id, status, shipping, fulfillmentReference, fulfilledByUserId, fulfilledAt } = props;
    await LoyaltyRedemptionModel.update(
      { status, shipping, fulfillmentReference, fulfilledByUserId, fulfilledAt },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async listRedemptions(userId: number, limit: number): Promise<Redemption[]> {
    const rows = await LoyaltyRedemptionModel.findAll({ where: { userId }, order: [['id', 'DESC']], limit });
    return rows.map(toRedemption);
  }

  async listOpenGifts(): Promise<Redemption[]> {
    const rows = await LoyaltyRedemptionModel.findAll({
      where: { giftProductId: { [Op.ne]: null }, status: { [Op.ne]: 'fulfilled' } },
      order: [['id', 'ASC']],
    });
    return rows.map(toRedemption);
  }
}
