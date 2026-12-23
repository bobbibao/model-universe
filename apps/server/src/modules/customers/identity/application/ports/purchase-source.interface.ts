export interface ICustomerPurchases {
  readonly userId: number;
  /** Delivered orders. */
  readonly completedOrders: number;
  /** The latest delivery, or the date of that order when no delivery time was kept. */
  readonly lastDeliveredAt: Date | null;
}

/** The orders module implements this and registers it with `IdentityFacade`. */
export interface IPurchaseSource {
  /** Of these accounts; one without a delivered order may be left out. */
  find(userIds: readonly number[]): Promise<ICustomerPurchases[]>;
  /** The next accounts after `afterUserId` with at least `minOrders` delivered orders, in ascending order of the id. */
  listBuyers(request: {
    readonly minOrders: number;
    readonly afterUserId: number;
    readonly limit: number;
  }): Promise<Pick<ICustomerPurchases, 'userId' | 'completedOrders'>[]>;
}
