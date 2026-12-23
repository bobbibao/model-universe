import type { ITransaction } from '#common/application/unit-of-work.interface.js';

/** What orders read of modules that have no facade yet. */
export interface IShopRecords {
  findEmail(userId: number, transaction?: ITransaction): Promise<string | null>;
  /** The carrier already knows how much cash to collect. */
  hasWaybill(orderId: number, transaction?: ITransaction): Promise<boolean>;
}

export const SHOP_RECORDS = Symbol('SHOP_RECORDS');
