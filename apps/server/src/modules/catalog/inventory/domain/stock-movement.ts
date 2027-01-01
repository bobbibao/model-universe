import { InvalidRequestError } from '#common/domain/errors.js';

/** A unit the shop got from a customer: bought or traded in, or kept after a pawn. */
export interface IUnitSource {
  readonly type: 'buyback' | 'pawn';
  /** The buyback request or the pawn contract. */
  readonly id: number;
}

/** The record that moved the stock. */
export interface IStockCause {
  readonly type:
    | IUnitSource['type']
    /** The unit a customer took in a trade; the id is the buyback request. */
    | 'buyback_trade'
    | 'checkout_session'
    | 'loyalty_redemption'
    | 'order'
    | 'reservation'
    | 'return_item'
    | 'stock_adjustment'
    | 'stock_import'
    | 'stock_transfer'
    | 'support_case';
  readonly id: number;
}

export interface IStockItem {
  readonly productId: number;
  readonly quantity: number;
}

export interface IStockMovement {
  readonly productId: number;
  readonly quantityChange: number;
  readonly stockAfter: number;
  readonly cause: IStockCause;
}

/**
 * One item per product, in the order of their ids. Everybody changes products in this order, so two buyers with the
 * same products never wait for each other.
 */
export const mergeStockItems = (items: readonly IStockItem[]): IStockItem[] => {
  const quantities = new Map<number, number>();
  for (const { productId, quantity } of items) {
    if (!Number.isSafeInteger(quantity) || quantity < 1)
      throw new InvalidRequestError(`Product ${productId} needs a whole quantity of at least 1.`);
    quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
  }
  return [...quantities]
    .map(([productId, quantity]) => ({ productId, quantity }))
    .sort((a, b) => a.productId - b.productId);
};
