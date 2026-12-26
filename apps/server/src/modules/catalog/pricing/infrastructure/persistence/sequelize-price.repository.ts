import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IDiscountRecord, IPriceRepository } from '../../application/ports/price.repository.interface.js';
import type { IAgentDiscounts, ICampaignDiscounts, IDiscount } from '../../domain/sale-price.policy.js';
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

  async listDiscounts(
    { now, since }: { readonly now: Date; readonly since: Date },
    transaction: ITransaction,
  ): Promise<IDiscountRecord[]> {
    const rows = await ProductDiscountModel.findAll({
      where: { [Op.or]: [{ endsAt: { [Op.gt]: now } }, { startsAt: { [Op.gt]: since } }] },
      order: [['id', 'ASC']],
      ...inside(transaction),
    });
    return rows.map(({ productId, percent, agentActionId, startsAt, endsAt, revokedAt }) => ({
      ...{ productId, percent, agentActionId, startsAt, endsAt },
      isEnded: revokedAt !== null,
    }));
  }

  async countRunning(campaignRefs: readonly string[], now: Date): Promise<ReadonlyMap<string, number>> {
    const rows = await ProductDiscountModel.findAll({
      attributes: ['campaignRef'],
      where: {
        campaignRef: { [Op.in]: [...campaignRefs] },
        revokedAt: null,
        startsAt: { [Op.lte]: now },
        endsAt: { [Op.gt]: now },
      },
    });
    const counts = new Map<string, number>();
    for (const { campaignRef } of rows)
      if (campaignRef !== null) counts.set(campaignRef, (counts.get(campaignRef) ?? 0) + 1);
    return counts;
  }

  async addDiscounts({ items, ...campaign }: ICampaignDiscounts, transaction: ITransaction): Promise<void> {
    await ProductDiscountModel.bulkCreate(
      items.map((item) => ({ ...item, ...campaign })),
      inside(transaction),
    );
  }

  async endDiscounts(
    { campaignRef, isAgentOnly }: { readonly campaignRef: string; readonly isAgentOnly: boolean },
    now: Date,
    transaction: ITransaction,
  ): Promise<number> {
    const [ended] = await ProductDiscountModel.update(
      { revokedAt: now },
      {
        where: {
          campaignRef,
          revokedAt: null,
          endsAt: { [Op.gt]: now },
          ...(isAgentOnly && { agentActionId: { [Op.ne]: null } }),
        },
        ...inside(transaction),
      },
    );
    return ended;
  }

  async addAgentDiscounts({ items, ...common }: IAgentDiscounts, transaction: ITransaction): Promise<number[]> {
    const rows = await ProductDiscountModel.bulkCreate(
      items.map((item) => ({ ...item, ...common })),
      inside(transaction),
    );
    return rows.map(({ id }) => id as number);
  }

  async endAgentDiscounts(ofActionIds: readonly number[], now: Date, transaction: ITransaction): Promise<number[]> {
    const [, rows] = await ProductDiscountModel.update(
      { revokedAt: now },
      {
        where: { agentActionId: { [Op.in]: [...ofActionIds] }, revokedAt: null },
        returning: true,
        ...inside(transaction),
      },
    );
    return rows.map(({ id }) => id as number);
  }

  async endByIds(ids: readonly number[], now: Date, transaction: ITransaction): Promise<number> {
    const [ended] = await ProductDiscountModel.update(
      { revokedAt: now },
      { where: { id: { [Op.in]: [...ids] }, revokedAt: null }, ...inside(transaction) },
    );
    return ended;
  }

  async resume(ids: readonly number[], now: Date, transaction: ITransaction): Promise<number> {
    const [resumed] = await ProductDiscountModel.update(
      { revokedAt: null },
      { where: { id: { [Op.in]: [...ids] }, endsAt: { [Op.gt]: now } }, ...inside(transaction) },
    );
    return resumed;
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
