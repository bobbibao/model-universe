import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Coupon, ICoupon, ICouponSupply } from '../../domain/coupons/coupon.entity.js';
import type { INewMemberCoupon } from '../../domain/coupons/member-coupon.js';

/** The voucher of a member as the member sees it. */
export interface IRewardCoupon extends Pick<
  ICoupon,
  | 'id'
  | 'code'
  | 'discountPercent'
  | 'fixedAmountVnd'
  | 'maxDiscountVnd'
  | 'maxShippingVnd'
  | 'minOrderVnd'
  | 'reservedOrderId'
  | 'usedAt'
> {
  readonly expirationDate: Date;
}

export interface IWalletCoupon {
  readonly coupon: Coupon;
  readonly title: string;
  readonly description: string | null;
}

/** A code of the agent for everybody, which the gateway held against its limits. */
export interface IAgentCoupon {
  readonly code: string;
  readonly title: string;
  readonly discountPercent: number;
  readonly startsAt: Date;
  readonly expiresAt: Date;
  readonly minOrderVnd: number;
  readonly usageLimit: number | null;
  readonly campaignRef: string | null;
  readonly agentActionId: number;
}

/** A code as the rules and the pages of promotions see it. */
export interface IPromotionCode {
  readonly code: string;
  readonly percent: number;
  readonly campaignRef: string | null;
  readonly isOfAgent: boolean;
  /** Switched on, started and not ended. */
  readonly isRunning: boolean;
  /** Its uses are gone. */
  readonly isUsedUp: boolean;
}

export interface ICouponRepository {
  find(code: string): Promise<Coupon | null>;
  /** Nobody else uses or changes the code until the transaction ends. */
  lock(code: string, transaction: ITransaction): Promise<Coupon | null>;
  /** Its counters and reservation; the terms of a coupon are written elsewhere. */
  saveUse(coupon: Coupon, transaction: ITransaction): Promise<void>;
  /** The rewards reserved for the order are used for good. Safe to repeat. */
  settleOrder(orderId: number, now: Date): Promise<void>;
  /** Nobody can use the running codes the agent made for this campaign any more. Answers how many that were. */
  endCampaign(campaignRef: string, transaction: ITransaction): Promise<number>;
  /** The codes the agent made for these campaigns, the oldest first. */
  listOfCampaigns(campaignRefs: readonly string[], now: Date): Promise<IPromotionCode[]>;
  /** What anybody can use now, every code of the agent, and `code` whoever made it. */
  listPromotionCodes(code: string | null, now: Date, transaction: ITransaction): Promise<IPromotionCode[]>;
  addAgentCoupon(coupon: IAgentCoupon, transaction: ITransaction): Promise<number>;
  /** One code of the agent, by its text or its id; `false` when it did not run any more. */
  endAgentCoupon(
    coupon: { readonly code: string } | { readonly id: number },
    transaction: ITransaction,
  ): Promise<boolean>;
  /** The customer saved the coupon to the wallet. */
  hasClaimed(couponId: number, userId: number, transaction?: ITransaction): Promise<boolean>;
  addMemberCoupon(coupon: INewMemberCoupon, transaction: ITransaction): Promise<number>;
  /** Nobody else saves the code until the transaction ends. */
  lockDrop(couponId: number, transaction: ITransaction): Promise<(ICouponSupply & { readonly coupon: Coupon }) | null>;
  /** The member saves the code. */
  addClaim(couponId: number, userId: number, transaction: ITransaction): Promise<void>;
  /**
   * What the customer can choose from now: own codes, public ones, saved ones and, of `typedCodes`, those for
   * everybody. The ones that end first come first.
   */
  listWallet(userId: number, typedCodes: readonly string[], now: Date): Promise<IWalletCoupon[]>;
  /** Up to 8 public codes that work now; free shipping comes first, then the lowest minimum order. */
  listStanding(now: Date): Promise<IWalletCoupon[]>;
  /** Up to 30 codes to save that are open or open within a day. */
  listDrops(now: Date): Promise<(IWalletCoupon & ICouponSupply)[]>;
  /** Which of these the member saved. */
  listClaimed(userId: number, couponIds: readonly number[]): Promise<ReadonlySet<number>>;
  listRewards(ownerUserId: number, couponIds: readonly number[]): Promise<IRewardCoupon[]>;
}

export const COUPON_REPOSITORY = Symbol('COUPON_REPOSITORY');
