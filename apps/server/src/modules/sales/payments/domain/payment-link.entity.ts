import { type IPayableRef, paymentMemo } from './payable.js';

export const OPEN_LINK_STATUSES = ['PENDING', 'PROCESSING'] as const;
/** How a link ends without money, in the words of payOS. */
export const CLOSED_LINK_STATUSES = ['CANCELLED', 'EXPIRED', 'FAILED'] as const;
export type ClosedLinkStatus = (typeof CLOSED_LINK_STATUSES)[number];
/**
 * `RECONCILIATION`: a link of the old shop whose money its hold could not take. The money waits on the hold as
 * `unallocated_receipt`, where a person decides about it; the link itself never changes again.
 */
export type PaymentLinkStatus =
  (typeof OPEN_LINK_STATUSES)[number] | ClosedLinkStatus | 'UNDERPAID' | 'PAID' | 'RECONCILIATION';

/** What the checkout needs to show the QR itself. */
export interface IPaymentLinkDetails {
  readonly providerLinkId: string;
  readonly checkoutUrl: string;
  readonly qrCode: string | null;
  readonly bankBin: string | null;
  readonly accountNumber: string | null;
  readonly accountName: string | null;
}

export interface IPaymentLinkProps {
  readonly id: number;
  readonly payable: IPayableRef;
  readonly providerOrderCode: number;
  /** The order the money belongs to; a checkout session has none until it is paid. */
  readonly orderId: number | null;
  readonly amountVnd: number;
  readonly expiresAt: Date;
  readonly status: PaymentLinkStatus;
  /** `null` until the provider created the link. */
  readonly details: IPaymentLinkDetails | null;
  readonly paidAt: Date | null;
  readonly externalReference: string | null;
}

type NewPaymentLinkProps = Pick<IPaymentLinkProps, 'id' | 'payable' | 'providerOrderCode' | 'amountVnd' | 'expiresAt'>;

/**
 * A payOS order code can never be used again, not even after a database restore, so it starts with the time in seconds
 * (10 digits). The last 4 digits come from the link: two customers paying in the same second never share a code, and
 * another `attempt` for the same link gives another one. It stays below `Number.MAX_SAFE_INTEGER`, the payOS limit.
 */
export const generateProviderOrderCode = (linkId: number, attempt = 0, now = new Date()): number =>
  Math.floor(now.getTime() / 1000) * 10_000 + ((linkId + attempt * 3331) % 10_000);

/** One request to pay an upfront amount online. Once paid, it never changes again. */
export class PaymentLink {
  private constructor(private current: IPaymentLinkProps) {}

  static create(props: NewPaymentLinkProps): PaymentLink {
    if (!Number.isSafeInteger(props.amountVnd) || props.amountVnd < 1)
      throw new RangeError('A payment link needs a positive whole VND amount.');
    return new PaymentLink({
      ...props,
      orderId: props.payable.type === 'order' ? props.payable.id : null,
      status: 'PENDING',
      details: null,
      paidAt: null,
      externalReference: null,
    });
  }

  /** For repositories only. */
  static restore(props: IPaymentLinkProps): PaymentLink {
    return new PaymentLink(props);
  }

  get props(): IPaymentLinkProps {
    return this.current;
  }

  /** The transfer memo the customer sees in the bank app. */
  get description(): string {
    return paymentMemo(this.current.payable);
  }

  get isPaid(): boolean {
    return this.current.status === 'PAID';
  }

  get isOpen(): boolean {
    return OPEN_LINK_STATUSES.some((status) => status === this.current.status);
  }

  /** payOS already knows the order code: try again with another one. */
  changeProviderOrderCode(providerOrderCode: number): void {
    if (this.isOpen) this.current = { ...this.current, providerOrderCode };
  }

  attachDetails(details: IPaymentLinkDetails): void {
    if (this.isOpen) this.current = { ...this.current, details };
  }

  /** Real money arrived. It counts even on a link that expired or was cancelled meanwhile. */
  confirm(transferredVnd: number, externalReference: string, paidAt: Date): void {
    if (this.isPaid || this.current.status === 'RECONCILIATION') return;
    const status = transferredVnd < this.current.amountVnd ? 'UNDERPAID' : 'PAID';
    this.current = { ...this.current, status, externalReference, paidAt };
  }

  /** The money was applied: a checkout session became this order. */
  assignOrder(orderId: number): void {
    this.current = { ...this.current, orderId };
  }

  /** No money is expected any more. A payment that arrived in the meantime stays. */
  close(status: ClosedLinkStatus): void {
    if (this.isOpen) this.current = { ...this.current, status };
  }
}
