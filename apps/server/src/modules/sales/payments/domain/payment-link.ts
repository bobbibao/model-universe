import type { IPayableRef } from './payable.js';

export const OPEN_LINK_STATUSES = ['PENDING', 'PROCESSING'] as const;
/** How a link ends without money, in the words of payOS. */
export const CLOSED_LINK_STATUSES = ['CANCELLED', 'EXPIRED', 'FAILED'] as const;
export type ClosedLinkStatus = (typeof CLOSED_LINK_STATUSES)[number];
export type PaymentLinkStatus = (typeof OPEN_LINK_STATUSES)[number] | ClosedLinkStatus | 'UNDERPAID' | 'PAID';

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
  readonly amountVnd: number;
  readonly description: string;
  readonly expiresAt: Date;
  readonly status: PaymentLinkStatus;
  /** `null` until the provider created the link. */
  readonly details: IPaymentLinkDetails | null;
  readonly paidAt: Date | null;
  readonly externalReference: string | null;
}

type NewPaymentLinkProps = Pick<
  IPaymentLinkProps,
  'id' | 'payable' | 'providerOrderCode' | 'amountVnd' | 'description' | 'expiresAt'
>;

/** One request to pay an upfront amount online. Once paid, it never changes again. */
export class PaymentLink {
  private constructor(private current: IPaymentLinkProps) {}

  static create(props: NewPaymentLinkProps): PaymentLink {
    if (!Number.isSafeInteger(props.amountVnd) || props.amountVnd < 1)
      throw new RangeError('A payment link needs a positive whole VND amount.');
    return new PaymentLink({ ...props, status: 'PENDING', details: null, paidAt: null, externalReference: null });
  }

  /** For repositories only. */
  static restore(props: IPaymentLinkProps): PaymentLink {
    return new PaymentLink(props);
  }

  get props(): IPaymentLinkProps {
    return this.current;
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
    if (this.isPaid) return;
    const status = transferredVnd < this.current.amountVnd ? 'UNDERPAID' : 'PAID';
    this.current = { ...this.current, status, externalReference, paidAt };
  }

  /** No money is expected any more. A payment that arrived in the meantime stays. */
  close(status: ClosedLinkStatus): void {
    if (this.isOpen) this.current = { ...this.current, status };
  }
}
