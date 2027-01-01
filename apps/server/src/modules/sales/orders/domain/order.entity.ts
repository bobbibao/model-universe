import { customerCancellationFeeVnd } from '@mu/domain';
import type { IGivenGift } from '#common/domain/given-gift.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import type { CustomerCancelReason, ICancellation, ICancelRequest, IStatedReason } from './cancellation.policy.js';

export const ORDER_STATUSES = ['PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type OrderPaymentStatus = 'PENDING' | 'PAID';

/** An unpaid order without its own deadline can be paid for this long. */
const DEFAULT_PAYMENT_HOURS = 24;
const HOUR_MS = 3_600_000;

/** Cancelling is only possible before shipping. */
const NEXT_STATUSES: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export interface IOrderLine {
  readonly id: number;
  readonly productId: number;
  readonly productName: string;
  readonly imageUrl: string;
  readonly quantity: number;
  /** What the customer paid for one unit, before vouchers. */
  readonly unitPriceVnd: number;
  /** The product as it was sold: model code, scale, condition, list price. */
  readonly snapshot: Readonly<Record<string, unknown>> | null;
}

export interface IOrder {
  readonly id: number;
  /** `null` for a sale at the counter to somebody without an account. */
  readonly customerUserId: number | null;
  readonly status: OrderStatus;
  readonly paymentStatus: OrderPaymentStatus;
  readonly subtotalVnd: number;
  readonly discountVnd: number;
  readonly shippingFeeVnd: number;
  readonly shippingDiscountVnd: number;
  readonly totalVnd: number;
  /** Verified money received before delivery. */
  readonly prepaidVnd: number;
  readonly upfrontDueVnd: number;
  readonly paymentPlan: 'deposit' | 'full' | null;
  readonly paymentSource: string | null;
  /** Cash on delivery counts once staff confirm it, not when the parcel arrives. */
  readonly requiresCollectionConfirmation: boolean;
  readonly cancellationFeeVnd: number;
  readonly cancellation: ICancellation | null;
  /** The customer asked; staff answer, because there is money to give back or a waybill to cancel. */
  readonly cancelRequest: ICancelRequest | null;
  readonly couponCode: string | null;
  /** What the voucher itself took off, without the rank benefit. */
  readonly voucherDiscountVnd: number;
  readonly freeshipCode: string | null;
  readonly recipientName: string;
  readonly phone: string;
  readonly paymentDueAt: Date | null;
  /** `null` for orders of before the delivery workflow: staff move those by hand. */
  readonly fulfillmentMethod: 'COURIER_COD' | 'DIRECT_MEETING' | null;
  /** Staff checked the order; a waybill can be made from now on. */
  readonly confirmedAt: Date | null;
  readonly confirmedByUserId: number | null;
  readonly deliveredAt: Date | null;
  /** From the delivery on; what the shop promised when it took the order. */
  readonly returnWindowHours: number;
  readonly createdAt: Date;
  readonly lines: readonly IOrderLine[];
  /** What the shop adds for free. */
  readonly gifts: readonly IGivenGift[];
}

export class Order {
  private constructor(private current: IOrder) {}

  static restore(order: IOrder): Order {
    return new Order(order);
  }

  get props(): IOrder {
    return this.current;
  }

  /** It has a payment plan and still waits at the shop. */
  get isPayable(): boolean {
    return this.current.paymentPlan !== null && this.current.status === 'PROCESSING';
  }

  /** What the customer still has to pay. */
  get outstandingVnd(): number {
    const { paymentStatus, status, totalVnd, prepaidVnd } = this.current;
    return paymentStatus === 'PAID' || status === 'CANCELLED' ? 0 : Math.max(0, totalVnd - prepaidVnd);
  }

  /** Money of a cancelled order is still in the shop. */
  get holdsMoneyAfterCancellation(): boolean {
    return this.current.status === 'CANCELLED' && this.current.prepaidVnd > this.current.cancellationFeeVnd;
  }

  get awaitsCollection(): boolean {
    const order = this.current;
    return order.requiresCollectionConfirmation && order.status === 'DELIVERED' && order.paymentStatus !== 'PAID';
  }

  /** Delivered and paid in full: points, vouchers and reviews count from here. */
  get isCompleted(): boolean {
    return this.current.status === 'DELIVERED' && this.current.paymentStatus === 'PAID';
  }

  get paymentDeadline(): Date {
    const { paymentDueAt, createdAt } = this.current;
    return paymentDueAt ?? new Date(createdAt.getTime() + DEFAULT_PAYMENT_HOURS * HOUR_MS);
  }

  /** Verified upfront money; `receivedVnd` is everything so far. Paid in full, nothing is left to collect. */
  receiveUpfront(receivedVnd: number): void {
    const { totalVnd, prepaidVnd } = this.current;
    if (!this.isPayable || receivedVnd <= prepaidVnd || receivedVnd > totalVnd)
      throw new ConflictError('This order cannot take this payment.');
    const isSettled = receivedVnd === totalVnd;
    const { paymentSource } = this.current;
    this.current = {
      ...this.current,
      prepaidVnd: receivedVnd,
      // A direct sale may be paid ahead in cash.
      paymentSource: paymentSource === 'CASH' ? 'CASH' : isSettled ? 'BANK_TRANSFER' : 'TRANSFER_PLUS_COD',
      ...(isSettled && { paymentStatus: 'PAID', requiresCollectionConfirmation: false }),
    };
  }

  /** The cash on delivery reached the shop. */
  confirmCollection(): void {
    if (!this.awaitsCollection) throw new ConflictError('Only an unpaid delivered order can receive a COD collection.');
    this.current = { ...this.current, paymentStatus: 'PAID' };
  }

  /** Staff accept the order. Confirming it again changes nothing and answers `false`. */
  confirm(staffUserId: number, now: Date): boolean {
    const { confirmedAt, status, prepaidVnd, upfrontDueVnd } = this.current;
    if (confirmedAt) return false;
    if (status !== 'PROCESSING')
      throw new ConflictError('The order is no longer in progress.', { reason: 'ORDER_NOT_PROCESSING' });
    this.requireNoOpenRequest();
    if (prepaidVnd < upfrontDueVnd)
      throw new ConflictError('The upfront payment has not arrived yet.', { reason: 'PREPAYMENT_REQUIRED' });
    this.current = { ...this.current, confirmedAt: now, confirmedByUserId: staffUserId };
    return true;
  }

  /** Staff move an order of before the delivery workflow; the others follow their waybill or handover. */
  moveOnByHand(next: 'SHIPPED' | 'DELIVERED', staffUserId: number, now: Date): void {
    if (this.current.fulfillmentMethod !== null)
      throw new ConflictError('This order moves on by itself with its waybill or handover.', {
        reason: 'STATUS_AUTOMATIC',
      });
    this.requireNoOpenRequest();
    this.moveOn(next, staffUserId, now);
  }

  /** The order follows its parcels or the handover; `staffUserId` is null when a carrier reported it. */
  follow(next: 'SHIPPED' | 'DELIVERED', staffUserId: number | null, now: Date): void {
    this.moveOn(next, staffUserId, now);
  }

  cancel(cancellation: ICancellation, decidedByUserId: number | null): void {
    this.requireNext('CANCELLED');
    const { cancelRequest } = this.current;
    const { note: decisionNote, at: decidedAt } = cancellation;
    const isCustomerCancellation = cancellation.by === 'customer' || cancellation.reason === 'customer_request';
    this.current = {
      ...this.current,
      status: 'CANCELLED',
      cancellation,
      cancellationFeeVnd: isCustomerCancellation ? customerCancellationFeeVnd(this.current) : 0,
      ...(cancelRequest?.status === 'PENDING' && {
        cancelRequest: { ...cancelRequest, status: 'APPROVED', decidedAt, decidedByUserId, decisionNote },
      }),
    };
  }

  /** Staff may also cancel while a request of the customer is open. */
  requireCancellable(): void {
    this.requireNext('CANCELLED');
  }

  requireCancellableByCustomer(): void {
    const { status } = this.current;
    if (status === 'SHIPPED')
      throw new ConflictError('The parcel is on its way: refuse it on delivery, or return it afterwards.', {
        reason: 'ORDER_IN_TRANSIT',
      });
    if (status !== 'PROCESSING')
      throw new ConflictError('Only an order in progress can be cancelled.', { reason: 'ORDER_NOT_CANCELLABLE' });
    this.requireNoOpenRequest();
  }

  requestCancellation(stated: IStatedReason<CustomerCancelReason>, now: Date): void {
    this.requireCancellableByCustomer();
    this.current = {
      ...this.current,
      cancelRequest: {
        ...stated,
        requestedAt: now,
        status: 'PENDING',
        decidedAt: null,
        decidedByUserId: null,
        decisionNote: null,
      },
    };
  }

  /** The order goes on as planned. */
  rejectCancellation(staffUserId: number, decisionNote: string, now: Date): void {
    const { cancelRequest } = this.current;
    if (cancelRequest?.status !== 'PENDING')
      throw new ConflictError('No cancellation request waits for an answer.', { reason: 'NO_CANCEL_REQUEST' });
    const decision = { status: 'REJECTED', decidedAt: now, decidedByUserId: staffUserId, decisionNote } as const;
    this.current = { ...this.current, cancelRequest: { ...cancelRequest, ...decision } };
  }

  private moveOn(next: 'SHIPPED' | 'DELIVERED', staffUserId: number | null, now: Date): void {
    this.requireNext(next);
    const { prepaidVnd, upfrontDueVnd, paymentPlan } = this.current;
    if (next === 'SHIPPED' && paymentPlan !== null && prepaidVnd < upfrontDueVnd)
      throw new ConflictError('The order ships after its upfront payment is verified.', {
        reason: 'PREPAYMENT_REQUIRED',
      });
    this.current = {
      ...this.current,
      status: next,
      // Shipping an order nobody confirmed confirms it.
      ...(!this.current.confirmedAt && { confirmedAt: now, confirmedByUserId: staffUserId }),
      ...(next === 'DELIVERED' && {
        deliveredAt: this.current.deliveredAt ?? now,
        // Delivery proves the payment only for orders of before cash on delivery had to be confirmed.
        ...(!this.current.requiresCollectionConfirmation && { paymentStatus: 'PAID' }),
      }),
    };
  }

  private requireNext(next: OrderStatus): void {
    const { status } = this.current;
    if (!NEXT_STATUSES[status].includes(next))
      throw new InvalidRequestError(`An order cannot go from ${status} to ${next}.`, { reason: 'STATUS_NOT_ALLOWED' });
  }

  private requireNoOpenRequest(): void {
    if (this.current.cancelRequest?.status === 'PENDING')
      throw new ConflictError('A cancellation request waits for an answer of the shop.', {
        reason: 'CANCEL_REQUEST_PENDING',
      });
  }
}
