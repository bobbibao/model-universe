import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ITradeProduct } from '../../domain/sale-items/trade-product.js';

/** `lock`: nobody else changes the product until the transaction ends. */
export interface IReadOptions {
  readonly transaction?: ITransaction | undefined;
  readonly lock?: boolean;
}

export interface ITradeProductReader {
  find(id: number, options?: IReadOptions): Promise<ITradeProduct | null>;
  findByCombination(combinationKey: string, options?: IReadOptions): Promise<ITradeProduct | null>;
  /** The oldest product of the shop's model. */
  findFirstOfModel(modelFamilyId: number, options?: IReadOptions): Promise<ITradeProduct | null>;
  /** Changes with everything a review before the sale looks at. */
  listingDigest(id: number, options?: IReadOptions): Promise<string>;
}

export const TRADE_PRODUCT_READER = Symbol('TRADE_PRODUCT_READER');
