import type { IHold } from './hold.entity.js';

/**
 * `unallocated_receipt`: real money that does not count for the hold. The request and approval of a refund and a
 * forfeit only exist from earlier years.
 */
export const HOLD_PAYMENT_KINDS = [
  'receipt',
  'unallocated_receipt',
  'refund',
  'refund_request',
  'refund_approved',
  'reversal',
  'forfeit',
] as const;
export type HoldPaymentKind = (typeof HOLD_PAYMENT_KINDS)[number];

export interface INewHoldPayment {
  readonly holdId: number;
  readonly kind: HoldPaymentKind;
  readonly amountVnd: number;
  readonly externalReference: string;
  /** Who verified the money; for payOS, the customer who paid. */
  readonly actorUserId: number;
  readonly reason: string;
  readonly metadata: Readonly<Record<string, unknown>>;
}

export interface IHoldPayment extends INewHoldPayment {
  readonly id: number;
  readonly createdAt: Date;
}

export const sumOf = (payments: readonly IHoldPayment[], ...kinds: readonly HoldPaymentKind[]): number =>
  payments.reduce((sum, { kind, amountVnd }) => (kinds.includes(kind) ? sum + amountVnd : sum), 0);

/** The customer's money that is still at the shop and did not move to an order. */
export const depositBalanceVnd = (hold: IHold, payments: readonly IHoldPayment[]): number =>
  Math.max(
    0,
    sumOf(payments, 'receipt', 'unallocated_receipt') -
      sumOf(payments, 'refund', 'reversal', 'forfeit') -
      hold.depositTransferredVnd,
  );
