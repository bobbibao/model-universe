import { Injectable } from '@nestjs/common';
import { Op, type Transaction, type WhereOptions } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IAgentCoupon,
  ICouponRepository,
  IPromotionCode,
  IWalletCoupon,
  IRewardCoupon,
} from '../../../application/coupons/coupon.repository.interface.js';
import { Coupon, type ICouponSupply } from '../../../domain/coupons/coupon.entity.js';
import type { INewMemberCoupon } from '../../../domain/coupons/member-coupon.js';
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

const toWalletCoupon = (row: CouponModel): IWalletCoupon => ({
  coupon: toCoupon(row),
  title: row.title,
  description: row.description,
});

const DAY_MS = 86_400_000;

const listCodes = async (
  where: WhereOptions,
  now: Date,
  transaction: Transaction | null,
): Promise<IPromotionCode[]> => {
  const rows = await CouponModel.findAll({ where, order: [['id', 'ASC']], transaction });
  return rows.map((row) => ({
    code: row.code,
    percent: row.discountPercent,
    campaignRef: row.campaignRef,
    isOfAgent: row.source === 'agent',
    isRunning: row.isActive && row.startDate <= now && row.expirationDate > now,
    isUsedUp: row.usageLimit !== null && row.usageCount >= row.usageLimit,
  }));
};

@Injectable()
export class CouponRepository implements ICouponRepository {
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

  listOfCampaigns(campaignRefs: readonly string[], now: Date): Promise<IPromotionCode[]> {
    return listCodes({ source: 'agent', campaignRef: { [Op.in]: [...campaignRefs] } }, now, null);
  }

  async listPromotionCodes(code: string | null, now: Date, transaction: ITransaction): Promise<IPromotionCode[]> {
    const isRunning = { isActive: true, startDate: { [Op.lte]: now }, expirationDate: { [Op.gt]: now } };
    const codes = await listCodes(
      { [Op.or]: [isRunning, { source: 'agent' }, { code }] },
      now,
      toSequelizeTransaction(transaction),
    );
    return codes.filter((found) => (found.isRunning && !found.isUsedUp) || found.isOfAgent || found.code === code);
  }

  async addAgentCoupon({ startsAt, expiresAt, ...terms }: IAgentCoupon, transaction: ITransaction): Promise<number> {
    const row = await CouponModel.create(
      { ...terms, startDate: startsAt, expirationDate: expiresAt, source: 'agent' },
      { transaction: toSequelizeTransaction(transaction) },
    );
    return row.id as number;
  }

  async endAgentCoupon(
    coupon: { readonly code: string } | { readonly id: number },
    transaction: ITransaction,
  ): Promise<boolean> {
    const [ended] = await CouponModel.update(
      { isActive: false },
      { where: { ...coupon, source: 'agent', isActive: true }, transaction: toSequelizeTransaction(transaction) },
    );
    return ended > 0;
  }

  async hasClaimed(couponId: number, userId: number, transaction?: ITransaction): Promise<boolean> {
    const count = await VoucherClaimModel.count({
      where: { couponId, userId },
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return count > 0;
  }

  async addMemberCoupon(coupon: INewMemberCoupon, transaction: ITransaction): Promise<number> {
    const { startsAt, expiresAt, isProfitGuarded, ...terms } = coupon;
    const row = await CouponModel.create(
      {
        ...terms,
        startDate: startsAt,
        expirationDate: expiresAt,
        profitGuard: isProfitGuarded,
        source: 'loyalty',
        usageLimit: 1,
      },
      { transaction: toSequelizeTransaction(transaction) },
    );
    return row.id as number;
  }

  async lockDrop(
    couponId: number,
    transaction: ITransaction,
  ): Promise<(ICouponSupply & { readonly coupon: Coupon }) | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await CouponModel.findByPk(couponId, { transaction: inTransaction, lock: inTransaction.LOCK.UPDATE });
    return row && { coupon: toCoupon(row), claimLimit: row.claimLimit, claimedCount: row.claimedCount };
  }

  async addClaim(couponId: number, userId: number, transaction: ITransaction): Promise<void> {
    const inTransaction = toSequelizeTransaction(transaction);
    await VoucherClaimModel.create({ couponId, userId }, { transaction: inTransaction });
    await CouponModel.increment('claimedCount', { where: { id: couponId }, transaction: inTransaction });
  }

  async listWallet(userId: number, typedCodes: readonly string[], now: Date): Promise<IWalletCoupon[]> {
    const claims = await VoucherClaimModel.findAll({ where: { userId }, attributes: ['couponId'] });
    const forEverybody = { ownerUserId: null, requiresClaim: false };
    const rows = await CouponModel.findAll({
      where: {
        isActive: true,
        startDate: { [Op.lte]: now },
        expirationDate: { [Op.gte]: now },
        kind: { [Op.ne]: 'member_template' },
        [Op.or]: [
          { ownerUserId: userId },
          { ...forEverybody, isPublic: true },
          { ...forEverybody, code: [...typedCodes] },
          { requiresClaim: true, id: claims.map(({ couponId }) => couponId) },
        ],
      },
      order: ['expirationDate', 'id'],
    });
    return rows.map(toWalletCoupon).filter(({ coupon }) => !coupon.isSpent);
  }

  async listStanding(now: Date): Promise<IWalletCoupon[]> {
    const rows = await CouponModel.findAll({
      where: {
        isPublic: true,
        requiresClaim: false,
        ownerUserId: null,
        isActive: true,
        kind: 'standard',
        startDate: { [Op.lte]: now },
        expirationDate: { [Op.gt]: now },
      },
      order: [['benefitType', 'DESC'], 'minOrderVnd', 'id'],
      limit: 8,
    });
    return rows.map(toWalletCoupon).filter(({ coupon }) => !coupon.isSpent);
  }

  async listDrops(now: Date): Promise<(IWalletCoupon & ICouponSupply)[]> {
    const rows = await CouponModel.findAll({
      where: {
        requiresClaim: true,
        isActive: true,
        ownerUserId: null,
        startDate: { [Op.lt]: new Date(now.getTime() + DAY_MS) },
        expirationDate: { [Op.gt]: now },
      },
      order: ['startDate', 'id'],
      limit: 30,
    });
    return rows
      .map((row) => ({ ...toWalletCoupon(row), claimLimit: row.claimLimit, claimedCount: row.claimedCount }))
      .filter(({ coupon }) => !coupon.isRetired);
  }

  async listClaimed(userId: number, couponIds: readonly number[]): Promise<ReadonlySet<number>> {
    const claims = await VoucherClaimModel.findAll({ where: { userId, couponId: [...couponIds] } });
    return new Set(claims.map(({ couponId }) => couponId));
  }

  async listRewards(ownerUserId: number, couponIds: readonly number[]): Promise<IRewardCoupon[]> {
    if (!couponIds.length) return [];
    const rows = await CouponModel.findAll({ where: { ownerUserId, id: { [Op.in]: [...couponIds] } } });
    return rows.map((row) => ({
      id: row.id as number,
      code: row.code,
      discountPercent: row.discountPercent,
      fixedAmountVnd: row.fixedAmountVnd,
      maxDiscountVnd: row.maxDiscountVnd,
      maxShippingVnd: row.maxShippingVnd,
      minOrderVnd: row.minOrderVnd,
      expirationDate: row.expirationDate,
      reservedOrderId: row.reservedOrderId,
      usedAt: row.usedAt,
    }));
  }
}
