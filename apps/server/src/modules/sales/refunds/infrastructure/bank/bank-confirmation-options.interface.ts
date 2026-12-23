export interface IBankConfirmationOptions {
  /** Shared with the bank adapter; unset when the shop has none. */
  readonly signingSecret: string | undefined;
}

export const BANK_CONFIRMATION_OPTIONS = Symbol('BANK_CONFIRMATION_OPTIONS');
