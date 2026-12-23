export interface IBuyer {
  readonly name: string;
  readonly phone: string;
  readonly email: string | null;
}

/** The facts the payment rules need about an order or a checkout session. Its own module decides them. */
export interface IPayableSnapshot {
  /** `null` for a sale without an account, which is never paid online. */
  readonly ownerUserId: number | null;
  readonly totalVnd: number;
  /** Verified upfront money so far. */
  readonly prepaidVnd: number;
  /** The deposit or the full amount, as the customer chose. */
  readonly upfrontDueVnd: number;
  /** It has a payment plan and is neither shipped nor cancelled. */
  readonly isOpen: boolean;
  /** Cancelled: the upfront money goes back to the customer. */
  readonly isCancelled: boolean;
  /** The part the shop keeps after a cancellation, approved by a person; 0 without one. */
  readonly cancellationFeeVnd: number;
  /** The carrier already knows how much cash to collect. */
  readonly hasWaybill: boolean;
  /** Delivered, and the cash on delivery is not confirmed yet. */
  readonly awaitsCollection: boolean;
  readonly paymentDueAt: Date;
  readonly buyer: IBuyer;
}
