import type { Hold, HoldQuote } from '@/features/holds/utils/hold';

export const holdOf = (values: Partial<Hold> = {}): Hold => ({
  ...{ id: 5, customerUserId: 7, policyVersion: 1, status: 'awaiting_payment', paymentState: 'NOT_ACTIVATED' },
  ...{ productId: 3, productName: 'HG Aerial', imageUrl: '/uploads/a.webp', quantity: 1, snapshot: {} },
  ...{ unitPriceVnd: 1_000_000, originalMerchandiseVnd: 1_000_000, discountVnd: 0, totalVnd: 1_000_000 },
  ...{ couponCode: null, benefitSnapshot: null, ruleVersion: 'hold-deposit-2026-10-28' },
  acceptedTerms: { version: 'hold-deposit-2026-10-28', text: 'Cọc giữ hàng.', acceptedAt: '2026-12-24T03:00:00.000Z' },
  ...{ paidVnd: 0, remainingVnd: 1_000_000, minimumInitialVnd: 200_000, unallocatedVnd: 0, unresolvedDepositVnd: 0 },
  ...{ refundedVnd: 0, forfeitedVnd: 0, depositTransferredVnd: 0, depositTransferredAt: null, orderId: null },
  ...{ startedAt: null, expiresAt: null, extensionDays: 0, isStockHeld: false },
  ...{ isDisputed: false, isPaymentReversed: false, needsReconciliation: false },
  ...{ recipient: null, deliveryMethod: null, isOnlinePayment: true, transfer: { memo: 'GH5', account: null } },
  ...{ payments: [], evidence: [], refunds: [], createdAt: '2026-12-24T03:00:00.000Z' },
  events: [{ id: 1, action: 'requested', reason: 'A note of the system.', createdAt: '2026-12-24T03:00:00.000Z' }],
  ...values,
});

/** The deposit arrived: the shop keeps the model. */
export const RUNNING_HOLD: Partial<Hold> = {
  ...{ status: 'holding', paymentState: 'HOLD_ACTIVE', paidVnd: 200_000, remainingVnd: 800_000, isStockHeld: true },
  ...{ startedAt: '2026-12-24T03:05:00.000Z', expiresAt: '2027-01-03T03:05:00.000Z' },
};

export const holdQuoteOf = (values: Partial<HoldQuote> = {}): HoldQuote => ({
  ...{ canBeHeld: true, merchandiseVnd: 1_000_000, discountVnd: 100_000, totalVnd: 900_000, voucherRefusal: null },
  ...{ minimumInitialVnd: 180_000, ruleVersion: 'hold-deposit-2026-10-28', days: [10, 15, 25, 30, 45] },
  terms: 'Cọc giữ hàng tính trên tiền hàng.',
  ...values,
});
