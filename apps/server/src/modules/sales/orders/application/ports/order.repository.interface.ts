import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { INewOrder, INewSale } from '../../domain/new-order.js';
import type { Order } from '../../domain/order.entity.js';

/** The order an earlier request with the same key placed. */
export interface IPlacedOrder {
  readonly orderId: number;
  readonly checkoutDigest: string | null;
}

export interface IOrderRepository {
  /** Answers with its id. */
  add(order: INewOrder, transaction: ITransaction): Promise<number>;
  findPlaced(customerUserId: number, checkoutKey: string, transaction?: ITransaction): Promise<IPlacedOrder | null>;
  /** The same for a direct sale. */
  addSale(sale: INewSale, transaction: ITransaction): Promise<number>;
  findSale(saleKey: string, transaction?: ITransaction): Promise<IPlacedOrder | null>;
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
  /** In progress, nothing paid and past the deadline, the oldest first. */
  listUnpaidOverdue(now: Date, limit: number): Promise<number[]>;
  /** Placed before then, ready for the shop to confirm, the oldest first. */
  listToConfirm(placedBefore: Date, limit: number): Promise<Order[]>;
  /** Confirmed courier orders in progress with their upfront money and no open request, the oldest first. */
  listReadyToShip(limit: number): Promise<number[]>;
  /** Unpaid orders whose customer asked before then to cancel and got no answer, the oldest first. */
  listUnansweredRequests(askedBefore: Date, limit: number): Promise<number[]>;
  /** Writes status, confirmation, delivery and cancellation. */
  saveProgress(order: Order, transaction: ITransaction): Promise<void>;
  /** Writes what a payment changes. */
  savePayment(order: Order, transaction: ITransaction): Promise<void>;
  /** The visit of a customer who collects the order; shipping knows its rules. */
  saveMeeting(orderId: number, meeting: Readonly<Record<string, unknown>>, transaction: ITransaction): Promise<void>;
}

export const ORDER_REPOSITORY = Symbol('ORDER_REPOSITORY');
