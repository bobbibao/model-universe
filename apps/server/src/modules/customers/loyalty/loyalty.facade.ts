import {
  GetMembershipQuery,
  type IMembershipView,
} from './application/points/queries/get-membership/get-membership.query.js';
import { GetWalletQuery } from './application/coupons/queries/get-wallet/get-wallet.query.js';
import { ListFreeShippingQuery } from './application/coupons/queries/list-free-shipping/list-free-shipping.query.js';
import type { IVoucherView } from './application/coupons/queries/voucher.view.js';
import { ReconcilePromotionsCommand } from './application/coupons/commands/reconcile-promotions/reconcile-promotions.command.js';
import { RunWeeklySaleCommand } from './application/sales/commands/run-weekly-sale/run-weekly-sale.command.js';
import { RenewStandingOffersCommand } from './application/coupons/commands/renew-standing-offers/renew-standing-offers.command.js';
import type { IFreeShippingTier } from '@mu/domain';
import { Inject, Injectable } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { AnnounceExpiringVouchersCommand } from './application/coupons/commands/announce-expiring-vouchers/announce-expiring-vouchers.command.js';
import { CreditMaturedOrdersCommand } from './application/points/commands/credit-matured-orders/credit-matured-orders.command.js';
import {
  type IReviewReward,
  RewardReviewCommand,
} from './application/points/commands/reward-review/reward-review.command.js';
import {
  COUPON_REPOSITORY,
  type IAgentCoupon,
  type ICouponRepository,
  type IPromotionCode,
} from './application/coupons/coupon.repository.interface.js';
import { type IPointLedger, POINT_LEDGER } from './application/points/point-ledger.interface.js';
import { BenefitCalculator, type ICartRequest } from './application/coupons/benefit.calculator.js';
import { type IReviewForPoints, reviewReference } from './domain/points/bonus-points.policy.js';
import type { ICartBenefits, IUsedCoupons } from './domain/coupons/cart-benefits.js';
import type { Coupon, ICouponHolder } from './domain/coupons/coupon.entity.js';

/**
 * What other modules may ask of loyalty. An order calls `lock`, creates its record with the amounts it
 * got, then calls `reserve` with its id. The caller reserves and releases once, by locking its own record.
 */
@Injectable()
export class LoyaltyFacade {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly calculator: BenefitCalculator,
    @Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository,
    @Inject(POINT_LEDGER) private readonly ledger: IPointLedger,
  ) {}

  /** The points this member can spend. */
  async availablePoints(userId: number): Promise<number> {
    return Math.max(0, await this.ledger.availablePoints(userId));
  }

  /** Products whose price no code of the shop may lower, by id, because nobody approved it. */
  listUntrustedPrices(items: Parameters<BenefitCalculator['listUntrustedPrices']>[0]): Promise<ReadonlySet<number>> {
    return this.calculator.listUntrustedPrices(items);
  }

  /** For the cart: a code that does not fit the cart comes back with its refusal, an unusable one throws. */
  quote(request: ICartRequest): Promise<ICartBenefits> {
    return this.calculator.calculate(request);
  }

  /** The same for placing an order or a hold: any refusal throws, and the codes stay locked until the transaction ends. */
  async lock(request: ICartRequest, transaction: ITransaction): Promise<ICartBenefits> {
    const benefits = await this.calculator.calculate(request, transaction);
    if (benefits.voucherRefusal) throw refused('VOUCHER_NOT_ELIGIBLE', benefits.voucherRefusal);
    if (benefits.freeshipRefusal) throw refused('FREESHIP_NOT_ELIGIBLE', benefits.freeshipRefusal);
    return benefits;
  }

  /** Counts the use and the budget of the codes; a member's reward is kept for this holder. */
  reserve(used: IUsedCoupons, holder: ICouponHolder, transaction: ITransaction): Promise<void> {
    return this.change(used, transaction, (coupon, amountVnd) => {
      coupon.reserve(holder, amountVnd);
    });
  }

  /** Gives everything back after a cancellation. */
  release(used: IUsedCoupons, holder: ICouponHolder, transaction: ITransaction): Promise<void> {
    return this.change(used, transaction, (coupon, amountVnd) => {
      coupon.release(holder, amountVnd);
    });
  }

  /** The hold became an order, which keeps its codes. */
  moveToOrder(used: IUsedCoupons, holdId: number, orderId: number, transaction: ITransaction): Promise<void> {
    return this.change(used, transaction, (coupon) => {
      coupon.moveToOrder(holdId, orderId);
    });
  }

  /** The points of a customer and where they came from. */
  getMembership(userId: number): Promise<IMembershipView> {
    return this.queryBus.execute(new GetMembershipQuery(userId));
  }

  /** The free shipping codes everybody can use now, from the smallest order to the biggest. */
  listFreeShipping(): Promise<IFreeShippingTier[]> {
    return this.queryBus.execute(new ListFreeShippingQuery());
  }

  /** The codes only this customer can use now. */
  async listPersonalVouchers(userId: number): Promise<IVoucherView[]> {
    const { vouchers } = await this.queryBus.execute(new GetWalletQuery(userId));
    return vouchers.filter(({ isPersonal }) => isPersonal);
  }

  /** In the transaction that saves a review of a received product; its member gets the points once. */
  rewardReview(userId: number, review: IReviewForPoints, transaction: ITransaction): Promise<IReviewReward> {
    return this.commandBus.execute(new RewardReviewCommand(userId, review, transaction));
  }

  /** What each of these reviews gave, by review id; the points for a review changed over time. */
  async pointsOfReviews(reviewIds: readonly number[]): Promise<ReadonlyMap<number, number>> {
    const points = await this.ledger.pointsFrom(reviewIds.map(reviewReference));
    return new Map(reviewIds.map((id) => [id, points.get(reviewReference(id)) ?? 0]));
  }

  /** Ends the running codes the agent made for a marketing campaign; answers how many. Safe to repeat. */
  endCampaignCoupons(campaignRef: string, transaction: ITransaction): Promise<number> {
    return this.coupons.endCampaign(campaignRef, transaction);
  }

  /** The codes the agent made for these campaigns, the oldest first. */
  listCampaignCodes(campaignRefs: readonly string[], now: Date): Promise<IPromotionCode[]> {
    return this.coupons.listOfCampaigns(campaignRefs, now);
  }

  /** For the rules of promotions: what anybody can use now, every code of the agent, and `code` whoever made it. */
  listPromotionCodes(code: string | null, now: Date, transaction: ITransaction): Promise<IPromotionCode[]> {
    return this.coupons.listPromotionCodes(code, now, transaction);
  }

  /** Only for the gateway of the agent, which holds the code against its limits. Answers its id. */
  addAgentCoupon(coupon: IAgentCoupon, transaction: ITransaction): Promise<number> {
    return this.coupons.addAgentCoupon(coupon, transaction);
  }

  /** Nobody can use this code of the agent any more; `false` when nobody could before. Codes of people go on. */
  endAgentCoupon(coupon: { readonly code: string } | { readonly id: number }, transaction: ITransaction) {
    return this.coupons.endAgentCoupon(coupon, transaction);
  }

  /** The hourly job: points for the orders whose days of return control have passed. */
  creditMaturedOrders(): Promise<void> {
    return this.commandBus.execute(new CreditMaturedOrdersCommand());
  }

  /** The hourly job: the offers the shop always has stay valid. */
  renewStandingOffers(): Promise<void> {
    return this.commandBus.execute(new RenewStandingOffersCommand());
  }

  /** The hourly job: the report of yesterday is written once. */
  reconcilePromotions(): Promise<void> {
    return this.commandBus.execute(new ReconcilePromotionsCommand());
  }

  /** Members hear that their own vouchers end soon. */
  announceExpiringVouchers(): Promise<void> {
    return this.commandBus.execute(new AnnounceExpiringVouchersCommand());
  }

  /** Every minute: a new week starts its sale soon after midnight on Monday. */
  runWeeklySale(): Promise<void> {
    return this.commandBus.execute(new RunWeeklySaleCommand());
  }

  private async change(
    used: IUsedCoupons,
    transaction: ITransaction,
    apply: (coupon: Coupon, amountVnd: number) => void,
  ): Promise<void> {
    const codes = [
      [used.couponCode, used.voucherDiscountVnd],
      [used.freeshipCode, used.shippingDiscountVnd],
    ] as const;
    for (const [code, amountVnd] of codes) {
      const coupon = code === null ? null : await this.coupons.lock(code, transaction);
      if (!coupon) continue;
      apply(coupon, amountVnd);
      await this.coupons.saveUse(coupon, transaction);
    }
  }
}

const refused = (reason: string, refusal: string) =>
  new ConflictError(`The code does not apply to this cart: ${refusal}.`, { reason });
