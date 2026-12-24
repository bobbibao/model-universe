export interface IReturnedOrder {
  readonly orderId: number;
  /** The return waits for the shop. */
  readonly isWaiting: boolean;
}

/** What orders need of returns. */
export interface IOrderReturns {
  /** The orders this customer returned something of; one can be named twice. */
  listOrdersOf(customerUserId: number): Promise<readonly IReturnedOrder[]>;
}
