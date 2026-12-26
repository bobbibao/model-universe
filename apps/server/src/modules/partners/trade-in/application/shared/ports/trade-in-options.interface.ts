/** The account that receives transfers people make by hand. */
export interface IReceivingAccount {
  readonly bankName: string;
  readonly accountNumber: string;
  readonly accountHolder: string;
}

export interface ITradeInOptions {
  /** `null`: the shop sends the account itself. */
  readonly receivingAccount: IReceivingAccount | null;
}

export const TRADE_IN_OPTIONS = Symbol('TRADE_IN_OPTIONS');
