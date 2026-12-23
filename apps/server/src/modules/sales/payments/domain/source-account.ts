import { ACCOUNT_NUMBER_PATTERN, BANK_BIN_PATTERN } from './bank-account.js';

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
