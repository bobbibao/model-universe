import { createHash } from 'node:crypto';

/** payOS pays only to a bank's 6-digit BIN and an all-digit account number. */
export const BANK_BIN_PATTERN = /^\d{6}$/;
export const ACCOUNT_NUMBER_PATTERN = /^\d{4,34}$/;

export interface IBankAccount {
  /** The bank's BIN; old records may have its name. */
  readonly bank: string;
  readonly number: string;
  readonly holder: string;
}

/** What the bank must repeat to prove that it paid the approved account. The same value as in the first shop. */
export const accountHash = ({ bank, number, holder }: IBankAccount): string =>
  createHash('sha256').update(JSON.stringify({ bank, number, holder })).digest('hex');

export const maskAccountNumber = (number: string): string => (number.length <= 4 ? number : `••••${number.slice(-4)}`);
