export interface IReceivingAccount {
  readonly bankName: string;
  readonly accountNumber: string;
  readonly accountHolder: string;
}

export interface IHoldOptions {
  /** Where customers transfer the deposit by hand; `null` until the shop set it. */
  readonly receivingAccount: IReceivingAccount | null;
}

export const HOLD_OPTIONS = Symbol('HOLD_OPTIONS');
