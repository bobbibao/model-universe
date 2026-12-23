import type { IReceivingAccount } from '../ports/trade-in-options.interface.js';

/** What a page needs to name a product. */
export interface IProductSummary {
  readonly id: number;
  readonly name: string;
  readonly sku: string;
}

export interface IPricedProductSummary extends IProductSummary {
  /** S for a reference, the list price for the product of a trade. */
  readonly priceVnd: number;
}

/** What the customer still owes, and how to pay it by bank transfer. */
export interface ITransferInstruction {
  readonly amountVnd: number;
  /** Names the request on the bank statement. */
  readonly memo: string;
  /** `null`: the shop sends the account itself. */
  readonly account: IReceivingAccount | null;
}
