import { ConflictError } from '#common/domain/errors.js';

export type OrderStatus = 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
export type OrderPaymentStatus = 'PENDING' | 'PAID';

/** An unpaid order without its own deadline can be paid for this long. */
const DEFAULT_PAYMENT_HOURS = 24;
const HOUR_MS = 3_600_000;

interface IOrderLine {
  readonly id: number;
  readonly productId: number;
  readonly productName: string;
  readonly imageUrl: string;
  readonly quantity: number;
  /** What the customer paid for one unit, before vouchers. */
  readonly unitPriceVnd: number;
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
  readonly couponCode: string | null;
  readonly recipientName: string;
  readonly phone: string;
  readonly paymentDueAt: Date | null;
  readonly deliveredAt: Date | null;
  readonly createdAt: Date;
  readonly lines: readonly IOrderLine[];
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
    this.current = {
      ...this.current,
      prepaidVnd: receivedVnd,
      paymentSource: isSettled ? 'BANK_TRANSFER' : 'TRANSFER_PLUS_COD',
      ...(isSettled && { paymentStatus: 'PAID', requiresCollectionConfirmation: false }),
    };
  }

  /** The cash on delivery reached the shop. */
  confirmCollection(): void {
    if (!this.awaitsCollection) throw new ConflictError('Only an unpaid delivered order can receive a COD collection.');
    this.current = { ...this.current, paymentStatus: 'PAID' };
  }
}
