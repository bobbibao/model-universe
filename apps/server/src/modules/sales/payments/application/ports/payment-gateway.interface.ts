import type { IBuyer } from '../../domain/payable-snapshot.interface.js';
import type { IPaymentLinkDetails, PaymentLinkStatus } from '../../domain/payment-link.js';

export interface ICreateLinkRequest {
  readonly providerOrderCode: number;
  readonly amountVnd: number;
  readonly description: string;
  readonly itemName: string;
  readonly expiresAt: Date;
  readonly returnUrl: string;
  readonly cancelUrl: string;
  readonly buyer: IBuyer;
}

/** A bank transfer the provider confirmed, with the account that paid: refunds go back to that account only. */
export interface IProviderTransaction {
  readonly reference: string;
  readonly amountVnd: number;
  readonly bankBin: string | null;
  readonly bankName: string | null;
  readonly accountNumber: string | null;
  readonly accountName: string | null;
}

/** Money the provider confirmed for one link. */
export interface IProviderPayment {
  readonly providerOrderCode: number;
  readonly amountVnd: number;
  readonly transactions: readonly IProviderTransaction[];
  readonly verifiedBy: 'payos_webhook' | 'payos_api';
}

export interface IProviderLink extends IProviderPayment {
  readonly status: PaymentLinkStatus;
}

export type CreateLinkOutcome =
  { readonly outcome: 'created'; readonly details: IPaymentLinkDetails } | { readonly outcome: 'duplicate_order_code' };

/** The online payment provider. A call it cannot answer rejects with `UnavailableError`. */
export interface IPaymentGateway {
  /** Without credentials, checkout keeps the manual bank transfer that staff verify. */
  readonly isEnabled: boolean;
  createLink(request: ICreateLinkRequest): Promise<CreateLinkOutcome>;
  getLink(providerOrderCode: number): Promise<IProviderLink>;
  cancelLink(providerOrderCode: number, reason: string): Promise<void>;
  /** The payment of a signed webhook, or `null` when it reports none; rejects a bad signature. */
  verifyWebhook(body: unknown): Promise<IProviderPayment | null>;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');
