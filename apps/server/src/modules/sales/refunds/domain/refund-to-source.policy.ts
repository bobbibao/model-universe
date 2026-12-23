import { ACCOUNT_NUMBER_PATTERN, BANK_BIN_PATTERN, maskAccountNumber } from './bank-account.js';

/** Owner limits (2026-11-06): refunds to the paying account within them need no reviewer. */
export const REFUND_TO_SOURCE_POLICY = {
  version: 'refund_to_source_v1',
  perRefundCapVnd: 2_000_000,
  dailyCapVnd: 10_000_000,
} as const;

/** The shop's clock, Asia/Ho_Chi_Minh: UTC+7 without daylight saving. */
const SHOP_OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 24 * 3_600_000;

/** One payment as payOS confirmed it. Some banks, wallets and cash deposits do not name the paying account. */
export interface IPaymentSource {
  readonly id: number;
  readonly amountVnd: number;
  readonly bankBin: string | null;
  readonly bankName: string | null;
  readonly accountNumber: string | null;
  readonly accountName: string | null;
}

/** The one account that paid. */
export interface ISourceAccount {
  readonly bankBin: string;
  readonly bankName: string | null;
  readonly accountNumber: string;
  readonly accountName: string | null;
  readonly paidVnd: number;
  readonly paymentSourceIds: readonly number[];
}

export type NoSourceAccountReason = 'no_source' | 'missing_account' | 'several_accounts' | 'paid_less_than_refund';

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

const withoutSpaces = (text: string | null): string => text?.replaceAll(/\s+/g, '') ?? '';

/**
 * The single account a refund can go back to: every payment names it, and it paid at least the refund. Anything else is
 * a decision for a person.
 */
export const resolveSourceAccount = (
  payments: readonly IPaymentSource[],
  refundVnd: number,
): ISourceAccount | NoSourceAccountReason => {
  const [first] = payments;
  if (!first) return 'no_source';
  const accounts = payments.map(({ bankBin, accountNumber }) => ({
    bankBin: withoutSpaces(bankBin),
    accountNumber: withoutSpaces(accountNumber),
  }));
  if (accounts.some((one) => !BANK_BIN_PATTERN.test(one.bankBin) || !ACCOUNT_NUMBER_PATTERN.test(one.accountNumber)))
    return 'missing_account';
  const [account, ...others] = new Map(accounts.map((one) => [`${one.bankBin}:${one.accountNumber}`, one])).values();
  if (!account || others.length > 0) return 'several_accounts';
  const paidVnd = payments.reduce((sum, { amountVnd }) => sum + amountVnd, 0);
  if (paidVnd < refundVnd) return 'paid_less_than_refund';
  return {
    ...account,
    bankName: first.bankName,
    accountName: first.accountName,
    paidVnd,
    paymentSourceIds: payments.map(({ id }) => id),
  };
};
