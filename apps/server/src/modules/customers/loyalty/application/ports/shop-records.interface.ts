import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IPriceEvidence } from '../../domain/list-price.policy.js';

/** What loyalty reads of modules whose facade does not say it yet. */
export interface IShopRecords {
  /** The latest approved voucher policy. */
  findVoucherPolicy(transaction?: ITransaction): Promise<IVoucherPolicyRecord | null>;
  /** By product id. */
  findPriceApprovals(
    productIds: readonly number[],
    transaction?: ITransaction,
  ): Promise<ReadonlyMap<number, Pick<IPriceEvidence, 'isListPriceVerified' | 'approvedPriceVnd'>>>;
  /** The shop's own goods that are for sale and in stock, by product id, with the day of their last receipt. */
  findStockedGoods(): Promise<ReadonlyMap<number, Date>>;
  /** By SKU. */
  findProductNames(
    skus: readonly string[],
  ): Promise<ReadonlyMap<string, { readonly id: number; readonly name: string }>>;
}

export interface IVoucherPolicyRecord {
  readonly version: number;
  readonly settings: Readonly<Record<string, unknown>>;
}

export const SHOP_RECORDS = Symbol('SHOP_RECORDS');
