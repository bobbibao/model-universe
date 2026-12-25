import type { AnswerOf, PostAnswerOf } from '@/lib/api/api-answer';

export type Hold = AnswerOf<'/api/v1/reservations/{reservationId}'>;
export type HoldSummary = AnswerOf<'/api/v1/reservations'>[number];
export type HoldQuote = PostAnswerOf<'/api/v1/reservations/quote'>;
type HoldStatus = Hold['status'];

const PAYABLE: ReadonlySet<HoldStatus> = new Set(['awaiting_payment', 'holding', 'delivery_requested']);
const DELIVERABLE: ReadonlySet<HoldStatus> = new Set(['holding', 'fully_paid', 'PAID_IN_FULL']);
const CANCELLABLE: ReadonlySet<HoldStatus> = new Set(['awaiting_payment', 'holding', 'PAID_IN_FULL', 'expired']);

export const holdPath = (id: number): string => `/reservations?hold=${String(id)}`;

/** Staff look at its money or at a dispute first. */
export const isUnderReview = ({ isDisputed, isPaymentReversed, needsReconciliation }: HoldSummary): boolean =>
  isDisputed || isPaymentReversed || needsReconciliation;

export const takesEvidence = ({ status }: HoldSummary): boolean => PAYABLE.has(status);

export const isPayable = (hold: HoldSummary): boolean =>
  hold.remainingVnd > 0 && !isUnderReview(hold) && PAYABLE.has(hold.status);

export const canAskDelivery = ({ status }: HoldSummary): boolean => DELIVERABLE.has(status);

export const canCancel = ({ status }: HoldSummary): boolean => CANCELLABLE.has(status);

const isEnded = ({ status }: HoldSummary): boolean => status === 'cancelled' || status === 'expired';

/** The one amount that says the most about a hold, by what happens to it. */
export const mainAmountOf = (hold: Hold) => {
  const { status, totalVnd, unresolvedDepositVnd, paidVnd, orderId, remainingVnd } = hold;
  if (isEnded(hold))
    return unresolvedDepositVnd > 0
      ? ({ label: 'customerPendingReconcile', amountVnd: unresolvedDepositVnd } as const)
      : ({ label: 'holdTotal', amountVnd: totalVnd } as const);
  if (status === 'cancel_requested') return { label: 'confirmedMoney', amountVnd: paidVnd } as const;
  if (orderId !== null) return { label: 'paidAtHold', amountVnd: paidVnd } as const;
  return { label: 'remaining', amountVnd: remainingVnd } as const;
};

/** Where the time of a hold says something else than a date. */
export const deadlineTextOf = ({ status, expiresAt }: HoldSummary) => {
  if (status === 'cancelled') return 'holdEnded';
  if (status === 'fully_paid' || status === 'PAID_IN_FULL') return 'status.PAID_IN_FULL';
  if (status === 'fulfilling' || status === 'completed') return 'movedToOrder';
  return expiresAt === null ? 'notStarted' : null;
};

/** What the customer agreed to, word for word; holds of earlier years may have none. */
export const acceptedTermsOf = ({ acceptedTerms }: HoldSummary) => {
  const { text, acceptedAt } = acceptedTerms ?? {};
  return typeof text === 'string' && typeof acceptedAt === 'string' ? { text, acceptedAt } : null;
};
