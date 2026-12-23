import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IPriceRepository } from '../../application/ports/price.repository.interface.js';
import type { ICampaignDiscounts, IDiscount } from '../../domain/sale-price.policy.js';
import type { ICostProfile } from '../../domain/unit-cost.js';
import { ProductCostProfileModel } from './product-cost-profile.model.js';
import { ProductDiscountModel } from './product-discount.model.js';

const inside = (transaction: ITransaction | undefined) =>
  transaction ? { transaction: toSequelizeTransaction(transaction) } : {};

@Injectable()
export class SequelizePriceRepository implements IPriceRepository {
  async runningDiscounts(
    productIds: readonly number[],
    now: Date,
    transaction?: ITransaction,
  ): Promise<ReadonlyMap<number, readonly IDiscount[]>> {
    const rows = await ProductDiscountModel.findAll({
      where: {
        productId: { [Op.in]: [...productIds] },
        revokedAt: null,
        startsAt: { [Op.lte]: now },
        endsAt: { [Op.gt]: now },
      },
      order: [['id', 'ASC']],
      ...inside(transaction),
    });
    const byProduct = new Map<number, IDiscount[]>();
    for (const { productId, percent, endsAt, campaignRef } of rows)
      byProduct.set(productId, [...(byProduct.get(productId) ?? []), { percent, endsAt, campaignRef }]);
    return byProduct;
  }

  async addDiscounts({ items, ...campaign }: ICampaignDiscounts, transaction: ITransaction): Promise<void> {
    await ProductDiscountModel.bulkCreate(
      items.map((item) => ({ ...item, ...campaign })),
      inside(transaction),
    );
  }

  async endDiscounts(campaignRef: string, now: Date, transaction: ITransaction): Promise<number> {
    const [ended] = await ProductDiscountModel.update(
      { revokedAt: now },
      { where: { campaignRef, revokedAt: null, endsAt: { [Op.gt]: now } }, ...inside(transaction) },
    );
    return ended;
  }

  async approvedCosts(
    productIds: readonly number[],
    transaction?: ITransaction,
  ): Promise<ReadonlyMap<number, ICostProfile>> {
    const rows = await ProductCostProfileModel.findAll({
      where: { productId: { [Op.in]: [...productIds] }, status: 'APPROVED' },
      ...inside(transaction),
    });
    return new Map(
      rows.map((row) => [
        row.productId,
        {
          buyInVnd: row.buyInVnd,
          repairVnd: row.repairVnd,
          packagingVnd: row.packagingVnd,
          handlingVnd: row.handlingVnd,
          shippingSubsidyVnd: row.shippingSubsidyVnd,
          fixedFeeVnd: row.fixedFeeVnd,
          expectedReturnVnd: row.expectedReturnVnd,
        },
      ]),
    );
  }
}
