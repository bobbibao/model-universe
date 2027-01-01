import { randomBytes } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { StockFacade } from '../../../../../../catalog/inventory/index.js';
import { ProductsFacade } from '../../../../../../catalog/products/index.js';
import type { IRedemption } from '../../../../domain/rewards/redemption.entity.js';
import {
  freeShippingVoucher,
  giftIdOf,
  isGiftAvailable,
  type IVoucherReward,
  VOUCHER_REWARDS,
} from '../../../../domain/rewards/reward.policy.js';
import { COUPON_REPOSITORY, type ICouponRepository } from '../../../coupons/coupon.repository.interface.js';
import { type IPointLedger, POINT_LEDGER } from '../../../points/point-ledger.interface.js';
import {
  type IPointsPolicyRecord,
  type IPurchaseRecords,
  PURCHASE_RECORDS,
} from '../../../points/purchase-records.interface.js';
import { type IRewardRepository, type NewRedemption, REWARD_REPOSITORY } from '../../reward.repository.interface.js';
import { policyMissing, requirePointsPolicy } from '../../../points/require-points-policy.js';
import { RedeemRewardCommand } from './redeem-reward.command.js';

const DAY_MS = 86_400_000;

type Reward = Pick<NewRedemption, 'pointsCost' | 'rewardSnapshot' | 'couponId' | 'giftProductId'>;

@CommandHandler(RedeemRewardCommand)
export class RedeemRewardHandler implements ICommandHandler<RedeemRewardCommand> {
  constructor(
    @Inject(REWARD_REPOSITORY) private readonly rewards: IRewardRepository,
    @Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository,
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
    @Inject(PURCHASE_RECORDS) private readonly records: IPurchaseRecords,
    private readonly products: ProductsFacade,
    private readonly stock: StockFacade,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ userId, rewardKey, requestKey }: RedeemRewardCommand): Promise<IRedemption> {
    const giftId = giftIdOf(rewardKey);
    return this.unitOfWork.run(async (transaction) => {
      const policy = await requirePointsPolicy(this.records, transaction);
      await this.ledger.lockMember(userId, transaction);
      const known = await this.rewards.findRedemption(userId, requestKey, transaction);
      if (known) {
        if (known.props.rewardKey === rewardKey) return known.props;
        throw new ConflictError('The request key was used for another reward.', { reason: 'REQUEST_KEY_REUSED' });
      }
      const voucher = giftId === null ? await this.findVoucher(rewardKey, transaction) : null;
      const available = await this.ledger.availablePoints(userId, transaction);
      const assertEnough = (points: number) => {
        if (available < points) throw new ConflictError('Not enough points.', { reason: 'NOT_ENOUGH_POINTS' });
      };
      const reward = voucher
        ? await this.issueVoucher(userId, voucher, policy, assertEnough, transaction)
        : await this.pickGift(giftId ?? 0, policy, assertEnough, transaction);
      const { props } = await this.rewards.addRedemption({ userId, requestKey, rewardKey, ...reward }, transaction);
      if (props.giftProductId !== null)
        await this.stock.take(
          [{ productId: props.giftProductId, quantity: 1 }],
          { type: 'loyalty_redemption', id: props.id },
          transaction,
        );
      await this.ledger.add(
        {
          userId,
          actorUserId: userId,
          sourceReference: `redemption:${props.id}`,
          kind: 'redeem',
          balanceDelta: -props.pointsCost,
          lifetimeDelta: 0,
          usedDelta: props.pointsCost,
          policyVersion: policy.version,
          reason: 'Customer redeemed an owned reward.',
          details: { redemptionId: props.id, rewardKey },
        },
        transaction,
      );
      return props;
    });
  }

  private async findVoucher(rewardKey: string, transaction: ITransaction): Promise<IVoucherReward> {
    const freeShipping = (await this.rewards.listFreeShipping(transaction)).filter(({ isActive }) => isActive);
    const voucher = [...VOUCHER_REWARDS, ...freeShipping.map(freeShippingVoucher)].find(({ key }) => key === rewardKey);
    if (!voucher) throw new InvalidRequestError('There is no such reward.', { reason: 'REWARD_UNKNOWN' });
    return voucher;
  }

  private async issueVoucher(
    userId: number,
    reward: IVoucherReward,
    policy: IPointsPolicyRecord,
    assertEnough: (points: number) => void,
    transaction: ITransaction,
  ): Promise<Reward> {
    assertEnough(reward.points);
    const days = policy.settings.voucherExpiryDays;
    if (typeof days !== 'number' || days < 1) throw policyMissing();
    const now = new Date();
    const couponId = await this.coupons.addMemberCoupon(
      {
        code: `MU-${randomBytes(10).toString('hex').toUpperCase()}`,
        ownerUserId: userId,
        title: 'Model Universe member reward',
        benefitType: reward.kind === 'freeship' ? 'freeship' : 'discount',
        discountPercent: reward.kind === 'percent' ? reward.amount : 0,
        fixedAmountVnd: reward.kind === 'fixed' ? reward.amount : 0,
        maxDiscountVnd: reward.kind === 'freeship' ? null : reward.maxDiscountVnd,
        maxShippingVnd: reward.kind === 'freeship' ? reward.amount : null,
        minOrderVnd: reward.minOrderVnd,
        isProfitGuarded: false,
        startsAt: now,
        expiresAt: new Date(now.getTime() + days * DAY_MS),
        policySnapshot: { name: 'loyalty', version: policy.version, settings: policy.settings },
      },
      transaction,
    );
    return {
      pointsCost: reward.points,
      rewardSnapshot: { ...reward, policyVersion: policy.version },
      couponId,
      giftProductId: null,
    };
  }

  private async pickGift(
    giftId: number,
    policy: IPointsPolicyRecord,
    assertEnough: (points: number) => void,
    transaction: ITransaction,
  ): Promise<Reward> {
    const gift = await this.rewards.findGift(giftId, transaction);
    const product = gift && (await this.products.lockSaleItems([gift.productId], transaction)).get(gift.productId);
    if (!gift?.isActive || !product || !isGiftAvailable(product))
      throw new ConflictError('The gift is no longer available.', { reason: 'GIFT_UNAVAILABLE' });
    assertEnough(gift.pointsCost);
    return {
      pointsCost: gift.pointsCost,
      rewardSnapshot: {
        kind: 'gift',
        productId: product.id,
        sku: product.sku,
        name: product.name,
        imageUrl: product.imageUrl,
        titleEn: gift.titleEn,
        titleVi: gift.titleVi,
        points: gift.pointsCost,
        policyVersion: policy.version,
      },
      couponId: null,
      giftProductId: product.id,
    };
  }
}
