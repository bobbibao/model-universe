import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Order } from '../../domain/order.entity.js';

export interface IOrderRepository {
  find(id: number, transaction?: ITransaction): Promise<Order | null>;
  /** Locks the orders until the transaction ends, always in the order of their ids. */
  lock(ids: readonly number[], transaction: ITransaction): Promise<Order[]>;
  /** By line id; a line that does not exist is missing. */
  orderIdsOf(lineIds: readonly number[], transaction?: ITransaction): Promise<ReadonlyMap<number, number>>;
  /** The lines that sold this product, the newest first. */
  listLineIds(productId: number): Promise<number[]>;
  /** Whether any of these products was ever ordered, whatever became of the order. */
  hasSales(productIds: readonly number[], transaction?: ITransaction): Promise<boolean>;
  /** The latest delivered orders of the customer, the newest first. */
  listDelivered(customerUserId: number, since: Date, limit: number): Promise<Order[]>;
  /** Cancelled since then, with an account, upfront money and no deduction. */
  listRefundable(cancelledSince: Date): Promise<number[]>;
  /** Writes what a payment changes. */
  savePayment(order: Order, transaction: ITransaction): Promise<void>;
}

export const ORDER_REPOSITORY = Symbol('ORDER_REPOSITORY');
