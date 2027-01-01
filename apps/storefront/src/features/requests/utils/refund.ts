import type { AnswerOf } from '@/lib/api/api-answer';

export type CustomerRefund = AnswerOf<'/api/v1/reservations/{reservationId}'>['refunds'][number];

const OPEN: ReadonlySet<CustomerRefund['status']> = new Set(['requested', 'approved']);

/** What the customer can still ask for: the money the shop holds, without what is on its way back. */
export const refundableVnd = (heldVnd: number, refunds: readonly CustomerRefund[]): number =>
  Math.max(
    0,
    refunds.reduce((left, { status, amountVnd }) => (OPEN.has(status) ? left - amountVnd : left), heldVnd),
  );

export interface IRefundRequest {
  readonly amountVnd: number;
  readonly reason: string;
  readonly account: { readonly bank: string; readonly number: string; readonly holder: string };
}
