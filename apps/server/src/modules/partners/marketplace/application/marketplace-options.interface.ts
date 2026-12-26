export interface IReceivingAccount {
  readonly bankName: string;
  readonly accountNumber: string;
  readonly accountHolder: string;
}

export interface IMarketplaceOptions {
  /** Where sellers send a guarantee; `null` while the shop named no account. */
  readonly receivingAccount: IReceivingAccount | null;
}

export const MARKETPLACE_OPTIONS = Symbol('MARKETPLACE_OPTIONS');
