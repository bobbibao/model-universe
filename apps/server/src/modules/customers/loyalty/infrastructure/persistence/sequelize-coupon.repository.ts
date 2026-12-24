import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { ICouponRepository } from '../../application/ports/coupon.repository.interface.js';
import { Coupon } from '../../domain/coupon.entity.js';
import { CouponModel } from './coupon.model.js';
import { VoucherClaimModel } from './voucher-claim.model.js';

const toCoupon = (row: CouponModel): Coupon =>
  Coupon.restore({
    id: row.id as number,
    code: row.code,
    source: row.source,
    ownerUserId: row.ownerUserId,
    isTemplate: row.kind === 'member_template',
    isActive: row.isActive,
    startsAt: row.startDate,
    expiresAt: row.expirationDate,
    benefitType: row.benefitType,
    discountPercent: row.discountPercent,
    fixedAmountVnd: row.fixedAmountVnd,
    maxDiscountVnd: row.maxDiscountVnd,
    maxShippingVnd: row.maxShippingVnd,
    minOrderVnd: row.minOrderVnd,
    cartType: row.cartType,
    eligibleSkus: row.eligibleSkus,
    excludedSkus: row.excludedSkus,
    minTier: row.minTier,
    isClaimRequired: row.requiresClaim,
    usageLimit: row.usageLimit,
    usageCount: row.usageCount,
    budgetVnd: row.budgetVnd,
    budgetUsedVnd: row.budgetUsedVnd,
    reservedOrderId: row.reservedOrderId,
    reservedHoldId: row.reservedHoldId,
    usedAt: row.usedAt,
  });

@Injectable()
export class SequelizeCouponRepository implements ICouponRepository {
  async find(code: string): Promise<Coupon | null> {
    const row = await CouponModel.findOne({ where: { code } });
    return row && toCoupon(row);
  }

  async lock(code: string, transaction: ITransaction): Promise<Coupon | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await CouponModel.findOne({
      where: { code },
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toCoupon(row);
  }

  async saveUse({ props }: Coupon, transaction: ITransaction): Promise<void> {
    const { id, usageCount, budgetUsedVnd, reservedOrderId, reservedHoldId } = props;
    await CouponModel.update(
      { usageCount, budgetUsedVnd, reservedOrderId, reservedHoldId },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async settleOrder(orderId: number, now: Date): Promise<void> {
    await CouponModel.update(
      { usedAt: now, usageCount: 1, reservedOrderId: null },
      { where: { source: 'loyalty', reservedOrderId: orderId } },
    );
  }

  async endCampaign(campaignRef: string, transaction: ITransaction): Promise<number> {
    const [ended] = await CouponModel.update(
      { isActive: false },
      {
        where: { campaignRef, source: 'agent', isActive: true },
        transaction: toSequelizeTransaction(transaction),
      },
    );
    return ended;
  }

  async hasClaimed(couponId: number, userId: number, transaction?: ITransaction): Promise<boolean> {
    const count = await VoucherClaimModel.count({
      where: { couponId, userId },
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return count > 0;
  }
}
