import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { COUPON_REPOSITORY, type ICouponRepository } from './application/ports/coupon.repository.interface.js';
import { BenefitCalculator, type ICartRequest } from './application/services/benefit.calculator.js';
import type { ICartBenefits, IUsedCoupons } from './domain/cart-benefits.js';
import type { Coupon, ICouponHolder } from './domain/coupon.entity.js';

/**
 * What checkout, orders and holds may ask of loyalty. An order calls `lock`, creates its record with the amounts it
 * got, then calls `reserve` with its id. The caller reserves and releases once, by locking its own record.
 */
@Injectable()
export class LoyaltyFacade {
  constructor(
    private readonly calculator: BenefitCalculator,
    @Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository,
  ) {}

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
