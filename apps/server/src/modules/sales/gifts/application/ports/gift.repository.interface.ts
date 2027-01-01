import type { IGivenGift } from '#common/domain/given-gift.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IGift, IGiftTerms } from '../../domain/gift.policy.js';

export type GiftQuantity = Pick<IGivenGift, 'giftId' | 'quantity'>;

export interface IGiftRepository {
  /** In the order they were added. */
  list(): Promise<IGift[]>;
  listActive(): Promise<IGift[]>;
  /** The same; nobody else takes or changes them until the transaction ends. */
  lockActive(transaction: ITransaction): Promise<IGift[]>;
  lock(id: number, transaction: ITransaction): Promise<IGift | null>;
  add(terms: IGiftTerms, stock: number, transaction: ITransaction): Promise<IGift>;
  change(id: number, terms: IGiftTerms, transaction: ITransaction): Promise<void>;
  /** Pieces that came in, or with a minus were lost. */
  addStock(id: number, change: number, transaction: ITransaction): Promise<void>;
  remove(id: number, transaction: ITransaction): Promise<void>;
  /** Out of the stock and into an order. */
  take(gifts: readonly GiftQuantity[], transaction: ITransaction): Promise<void>;
  /** Back again. A gift that was deleted meanwhile is left out. */
  giveBack(gifts: readonly GiftQuantity[], transaction: ITransaction): Promise<void>;
}

export const GIFT_REPOSITORY = Symbol('GIFT_REPOSITORY');
