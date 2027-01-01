import type { IGivenGift } from '#common/domain/given-gift.js';
import { ConflictError } from '#common/domain/errors.js';
import type { ICartItem } from './cart.js';
import type { ICheckoutRequest, IDeliveryPlan } from './checkout-request.js';
import type { IOrderTotals } from './order-totals.js';

/** `PAID` is a state of the first shop only: there the order came after the payment, here with it. */
export type CheckoutStatus = 'OPEN' | 'PAID' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED' | 'FAILED';

export interface IHeldCodes {
  readonly couponCode: string | null;
  readonly voucherDiscountVnd: number;
  readonly freeshipCode: string | null;
  readonly shippingDiscountVnd: number;
}

/** A checkout that waits for its QR payment. It holds the stock; its order exists once the money is there. */
export interface ICheckoutSession extends IOrderTotals {
  readonly id: number;
  readonly customerUserId: number;
  /** The same request sent twice is one checkout. */
  readonly requestKey: string;
  readonly request: ICheckoutRequest;
  readonly plan: IDeliveryPlan;
  /** The fee and packing the customer saw; the order keeps them. */
  readonly shippingQuote: object | null;
  readonly attribution: Readonly<Record<string, unknown>> | null;
  readonly hasMarketingConsent: boolean;
  readonly status: CheckoutStatus;
  readonly expiresAt: Date;
  readonly heldItems: readonly ICartItem[];
  readonly heldGifts: readonly IGivenGift[];
  /** What the codes take off. They are held like the stock, so nobody uses them up while this customer pays. */
  readonly heldCodes: IHeldCodes | null;
  /** The order costs what the cart cost then, also when a sale or a code ends while the customer pays. */
  readonly openedAt: Date;
  /** `null` while the stock, the gifts and the codes are held. */
  readonly holdReleasedAt: Date | null;
  readonly paidVnd: number;
  readonly paymentReference: string | null;
  readonly orderId: number | null;
  readonly failureReason: string | null;
}

const MAX_REASON_LENGTH = 1000;

export class CheckoutSession {
  private constructor(private current: ICheckoutSession) {}

  static restore(session: ICheckoutSession): CheckoutSession {
    return new CheckoutSession(session);
  }

  get props(): ICheckoutSession {
    return this.current;
  }

  /** Money that comes after the countdown, or after cancelling, still becomes the order the customer paid for. */
  get acceptsPayment(): boolean {
    const { status } = this.current;
    return status === 'OPEN' || status === 'EXPIRED' || status === 'CANCELLED';
  }

  isOverdue(now: Date): boolean {
    return this.current.status === 'OPEN' && this.current.expiresAt <= now;
  }

  /** Ends an unpaid checkout; one that ended meanwhile stays as it is and answers `false`. */
  close(status: 'CANCELLED' | 'EXPIRED', reason: string | null = null): boolean {
    if (this.current.status !== 'OPEN') return false;
    this.current = { ...this.current, status, failureReason: reason };
    return true;
  }

  /** The stock to give back, once. */
  releaseHold(now: Date): readonly ICartItem[] {
    if (this.current.holdReleasedAt) return [];
    this.current = { ...this.current, holdReleasedAt: now };
    return this.current.heldItems;
  }

  complete(orderId: number, paidVnd: number, paymentReference: string): void {
    if (!this.acceptsPayment) throw new ConflictError('This checkout is already paid.', { reason: 'ALREADY_PAID' });
    this.current = { ...this.current, status: 'COMPLETED', orderId, paidVnd, paymentReference, failureReason: null };
  }

  /** Paid, but no order can be made of it: staff give the money back. A completed checkout stays completed. */
  failPaid(paidVnd: number, paymentReference: string, reason: string): boolean {
    if (!this.acceptsPayment) return false;
    const failureReason = reason.slice(0, MAX_REASON_LENGTH);
    this.current = { ...this.current, status: 'FAILED', paidVnd, paymentReference, failureReason };
    return true;
  }
}
