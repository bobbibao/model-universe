import { type IFreeShipping, isTierAtLeast, type IVoucher, type MemberTier, type MemberTierName } from '@mu/domain';
import type { DomainError } from '#common/domain/domain.error.js';
import { ConflictError, InvalidRequestError, NotFoundError, UnauthorizedError } from '#common/domain/errors.js';

export type CouponSlot = 'discount' | 'freeship';

/**
 * What a coupon is taken for; a hold becomes an order when the shop confirms its delivery. A checkout counts as a use
 * while its customer pays; the reward of one member needs no such count.
 */
export interface ICouponHolder {
  readonly type: 'order' | 'hold' | 'checkout';
  readonly id: number;
}

export interface ICoupon {
  readonly id: number;
  readonly code: string;
  /** `loyalty`: a reward one member uses once; `agent`: a code of the growth agent with its own limits. */
  readonly source: string;
  /** The member it belongs to; `null` for everybody. */
  readonly ownerUserId: number | null;
  /** Members get their own code from a template; nobody types the template. */
  readonly isTemplate: boolean;
  readonly isActive: boolean;
  readonly startsAt: Date;
  readonly expiresAt: Date;
  readonly benefitType: CouponSlot;
  readonly discountPercent: number;
  readonly fixedAmountVnd: number;
  readonly maxDiscountVnd: number | null;
  readonly maxShippingVnd: number | null;
  readonly minOrderVnd: number;
  readonly cartType: IVoucher['cartType'];
  readonly eligibleSkus: readonly string[] | null;
  readonly excludedSkus: readonly string[] | null;
  readonly minTier: MemberTierName | null;
  /** The member has to save it to the wallet first. */
  readonly isClaimRequired: boolean;
  readonly usageLimit: number | null;
  readonly usageCount: number;
  readonly budgetVnd: number | null;
  readonly budgetUsedVnd: number;
  readonly reservedOrderId: number | null;
  readonly reservedHoldId: number | null;
  readonly usedAt: Date | null;
}

/** How many members may save it, `null` for everybody, and how many did. */
export interface ICouponSupply {
  readonly claimLimit: number | null;
  readonly claimedCount: number;
}

interface ICouponUser {
  readonly userId: number | null;
  readonly tier: MemberTier;
  readonly hasClaimed: boolean;
}

/** Codes of a promotion that no longer runs. */
const RETIRED_CODE = /^D\d{6}-(00|12|20)$/i;
/** The owner's decision of 2026-12-12: these always apply on their own terms, without the profit checks. */
const EXEMPT_CODE = /^(MEMBER-\d+|FREESHIP(10|30|50))$/;

export const normalizeCouponCode = (code: string): string => code.trim().toUpperCase();

export class Coupon {
  private constructor(private current: ICoupon) {}

  static restore(coupon: ICoupon): Coupon {
    return new Coupon(coupon);
  }

  get props(): ICoupon {
    return this.current;
  }

  get isCampaignCode(): boolean {
    return this.current.source === 'agent';
  }

  private get isReward(): boolean {
    return this.current.source === 'loyalty';
  }

  get isRetired(): boolean {
    return RETIRED_CODE.test(this.current.code);
  }

  /** Whether nothing is left of it: a customer has no use for seeing it. */
  get isSpent(): boolean {
    const { usedAt, reservedOrderId, usageLimit, usageCount, budgetVnd, budgetUsedVnd } = this.current;
    return (
      this.isRetired ||
      (usedAt ?? reservedOrderId) !== null ||
      (usageLimit !== null && usageCount >= usageLimit) ||
      (budgetVnd !== null && budgetUsedVnd >= budgetVnd)
    );
  }

  /** Nobody has to be a better member, and no goods are left out. */
  get isForAnyGoods(): boolean {
    const { minTier, cartType, eligibleSkus, excludedSkus } = this.current;
    return minTier === null && cartType === 'any' && !eligibleSkus?.length && !excludedSkus?.length;
  }

  /** As a main voucher of the voucher rules. */
  get voucher(): IVoucher {
    const coupon = this.current;
    return {
      percentBps: coupon.discountPercent * 100,
      fixedVnd: coupon.fixedAmountVnd || null,
      capVnd: coupon.maxDiscountVnd,
      minimumOrderVnd: coupon.minOrderVnd,
      cartType: coupon.cartType,
      eligibleSkus: coupon.eligibleSkus,
      excludedSkus: coupon.excludedSkus,
      isGuarded: !EXEMPT_CODE.test(coupon.code),
    };
  }

  get freeShipping(): IFreeShipping {
    const { code, minOrderVnd, maxShippingVnd } = this.current;
    return { minimumOrderVnd: minOrderVnd, maximumVnd: maxShippingVnd ?? 0, isGuarded: !EXEMPT_CODE.test(code) };
  }

  /** Throws the first reason why this customer cannot use it on goods of the shop worth `subtotalVnd`. */
  assertUsable(slot: CouponSlot, subtotalVnd: number, user: ICouponUser, now: Date): void {
    const refusal = this.lifeRefusal(subtotalVnd, user.userId, now) ?? this.customerRefusal(slot, user);
    if (refusal) throw refusal;
  }

  /** Throws the first reason why this member cannot save it to the wallet now. */
  assertSavable(
    { claimLimit, claimedCount }: ICouponSupply,
    { hasClaimed, tier }: Pick<ICouponUser, 'hasClaimed' | 'tier'>,
    now: Date,
  ): void {
    const { code, isClaimRequired, isActive, ownerUserId, startsAt, expiresAt, minTier } = this.current;
    if (!isClaimRequired || !isActive || ownerUserId !== null || RETIRED_CODE.test(code)) throw couponNotFound();
    if (startsAt > now) throw new ConflictError('The code opens later.', { reason: 'DROP_NOT_OPEN' });
    if (expiresAt < now) throw new ConflictError('The code has expired.', { reason: 'DROP_EXPIRED' });
    if (hasClaimed) throw new ConflictError('You saved this code already.', { reason: 'DROP_CLAIMED' });
    if (claimLimit !== null && claimedCount >= claimLimit)
      throw new ConflictError('Every code was saved already.', { reason: 'DROP_SOLD_OUT' });
    if (!isTierAtLeast(tier.name, minTier)) throw tierTooLow(minTier);
  }

  /** The same without the cart: whether this customer can use it at all now. */
  assertLive(subtotalVnd: number, userId: number, now: Date): void {
    const refusal = this.lifeRefusal(subtotalVnd, userId, now);
    if (refusal) throw refusal;
  }

  private lifeRefusal(subtotalVnd: number, userId: number | null, now: Date): DomainError | null {
    const coupon = this.current;
    if (RETIRED_CODE.test(coupon.code))
      return new ConflictError('This promotion no longer runs.', { reason: 'PROMOTION_RETIRED' });
    if (subtotalVnd < 1)
      return new ConflictError('The code needs goods sold by the shop.', { reason: 'BENEFIT_CONFLICT' });
    if (coupon.isTemplate || (coupon.ownerUserId !== null && coupon.ownerUserId !== userId)) return couponNotFound();
    if (this.isReward && (coupon.reservedOrderId ?? coupon.reservedHoldId ?? coupon.usedAt) !== null)
      return new ConflictError('This reward is already reserved or used.', { reason: 'REWARD_UNAVAILABLE' });
    if (!coupon.isActive) return invalid('The code is not active.', 'COUPON_INACTIVE');
    if (coupon.budgetVnd !== null && coupon.budgetUsedVnd >= coupon.budgetVnd) return outOfBudget();
    if (coupon.startsAt > now) return invalid('The code is not valid yet.', 'COUPON_NOT_STARTED');
    if (coupon.expiresAt < now) return invalid('The code has expired.', 'COUPON_EXPIRED');
    if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit)
      return invalid('The code has been used up.', 'COUPON_USED_UP');
    if (subtotalVnd < coupon.minOrderVnd)
      return invalid(`The code needs an order of at least ${coupon.minOrderVnd} VND.`, 'MINIMUM_ORDER');
    return null;
  }

  private customerRefusal(slot: CouponSlot, { userId, tier, hasClaimed }: ICouponUser): DomainError | null {
    const { benefitType, isClaimRequired, minTier } = this.current;
    if (benefitType !== slot) return invalid(`This is a ${benefitType} code.`, 'VOUCHER_SLOT');
    if (isClaimRequired && userId === null)
      return new UnauthorizedError('Sign in to use a saved code.', { reason: 'VOUCHER_NOT_CLAIMED' });
    if (isClaimRequired && !hasClaimed)
      return new ConflictError('Save the code to the wallet first.', { reason: 'VOUCHER_NOT_CLAIMED' });
    if (!isTierAtLeast(tier.name, minTier)) return tierTooLow(minTier);
    return null;
  }

  assertBudget(amountVnd: number): void {
    const { budgetVnd, budgetUsedVnd } = this.current;
    if (budgetVnd !== null && budgetUsedVnd + amountVnd > budgetVnd) throw outOfBudget();
  }

  reserve(holder: ICouponHolder, amountVnd: number): void {
    this.assertBudget(amountVnd);
    const { budgetVnd, budgetUsedVnd, usageCount } = this.current;
    this.current = {
      ...this.current,
      ...(budgetVnd !== null && { budgetUsedVnd: budgetUsedVnd + amountVnd }),
      ...(this.isReward ? reservation(holder) : { usageCount: usageCount + 1 }),
    };
  }

  /** A cancelled order or hold gives its use back. */
  release(holder: ICouponHolder, amountVnd: number): void {
    const { budgetVnd, budgetUsedVnd, usageCount } = this.current;
    const isRefundable = budgetVnd !== null && budgetUsedVnd >= amountVnd;
    this.current = {
      ...this.current,
      ...(isRefundable && { budgetUsedVnd: budgetUsedVnd - amountVnd }),
      ...(!this.isReward && { usageCount: Math.max(0, usageCount - 1) }),
      ...(this.isHeldBy(holder) && reservation(null)),
    };
  }

  /** The hold became an order. */
  moveToOrder(holdId: number, orderId: number): void {
    if (this.isHeldBy({ type: 'hold', id: holdId }))
      this.current = { ...this.current, ...reservation({ type: 'order', id: orderId }) };
  }

  private isHeldBy({ type, id }: ICouponHolder): boolean {
    if (type === 'checkout') return false;
    return (type === 'order' ? this.current.reservedOrderId : this.current.reservedHoldId) === id;
  }
}

const reservation = (holder: ICouponHolder | null) => ({
  reservedOrderId: holder?.type === 'order' ? holder.id : null,
  reservedHoldId: holder?.type === 'hold' ? holder.id : null,
});

const invalid = (message: string, reason: string) => new InvalidRequestError(message, { reason });

const outOfBudget = () => new ConflictError('The budget of this promotion is used up.', { reason: 'VOUCHER_BUDGET' });

const tierTooLow = (minTier: MemberTierName | null) =>
  new ConflictError(`The code is for members from tier ${minTier ?? ''}.`, { reason: 'VOUCHER_TIER' });
export const couponNotFound = () => new NotFoundError('There is no such code.', { reason: 'COUPON_NOT_FOUND' });
