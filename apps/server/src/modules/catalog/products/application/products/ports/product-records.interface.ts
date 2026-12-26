import type { ITransaction } from '#common/application/unit-of-work.interface.js';

/** What other areas of the shop recorded about a product. */
export interface IProductRecords {
  /** Orders, receipts, holds, rewards, returns, buybacks, pawns or stock alerts point to it. */
  hasHistory(productId: number, transaction?: ITransaction): Promise<boolean>;
  /** It was pawned, and the shop does not own it beyond dispute yet. */
  isHeldByPawn(productId: number, transaction: ITransaction): Promise<boolean>;
}

export const PRODUCT_RECORDS = Symbol('PRODUCT_RECORDS');
