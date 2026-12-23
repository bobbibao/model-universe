import { maskAccountNumber } from './bank-account.js';
import type { ISourceAccount } from './source-account.js';

/** Owner limits (2026-11-06): refunds to the paying account within them need no reviewer. */
export const REFUND_TO_SOURCE_POLICY = {
  version: 'refund_to_source_v1',
  perRefundCapVnd: 2_000_000,
  dailyCapVnd: 10_000_000,
} as const;

/** The shop's clock, Asia/Ho_Chi_Minh: UTC+7 without daylight saving. */
const SHOP_OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 24 * 3_600_000;

/** The paying account, as it is shown to people; the full number is in the refund's `account`. */
export interface IPaidFrom {
  readonly paymentSourceIds: readonly number[];
  readonly bankName: string | null;
  readonly maskedAccount: string;
  readonly paidVnd: number;
}

/** Why a refund needed no reviewer. */
export interface IAutoApproval {
  readonly policy: string;
  readonly perRefundCapVnd: number;
  readonly dailyCapVnd: number;
  /** What had been approved this way today before it. */
  readonly autoTodayBeforeVnd: number;
  readonly at: string;
}

export const isWithinPolicy = (refundVnd: number, autoTodayVnd: number): boolean =>
  refundVnd > 0 &&
  refundVnd <= REFUND_TO_SOURCE_POLICY.perRefundCapVnd &&
  autoTodayVnd + refundVnd <= REFUND_TO_SOURCE_POLICY.dailyCapVnd;

export const shopDayStart = (now: Date): Date =>
  new Date(Math.floor((now.getTime() + SHOP_OFFSET_MS) / DAY_MS) * DAY_MS - SHOP_OFFSET_MS);

export const autoApproval = (autoTodayBeforeVnd: number, now: Date): IAutoApproval => ({
  policy: REFUND_TO_SOURCE_POLICY.version,
  perRefundCapVnd: REFUND_TO_SOURCE_POLICY.perRefundCapVnd,
  dailyCapVnd: REFUND_TO_SOURCE_POLICY.dailyCapVnd,
  autoTodayBeforeVnd,
  at: now.toISOString(),
});

export const paidFrom = ({ paymentSourceIds, bankName, accountNumber, paidVnd }: ISourceAccount): IPaidFrom => ({
  paymentSourceIds,
  bankName,
  maskedAccount: maskAccountNumber(accountNumber),
  paidVnd,
});
