import type { IBankPayout } from '../../domain/refund.entity.js';

export interface IBankConfirmation extends IBankPayout {
  readonly refundId: number;
}

/** The optional bank adapter that reports finished payouts to the shop. */
export interface IBankConfirmationVerifier {
  /** The payout of a signed report; rejects a bad or old signature, and everything while no key is configured. */
  verify(body: unknown, signature: string | undefined): IBankConfirmation;
}

export const BANK_CONFIRMATION_VERIFIER = Symbol('BANK_CONFIRMATION_VERIFIER');
