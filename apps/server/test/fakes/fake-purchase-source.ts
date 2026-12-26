import type { ICustomerPurchases, IPurchaseSource } from '#modules/customers/identity/index.js';

/** Delivered orders as the orders module will count them. */
export class FakePurchaseSource implements IPurchaseSource {
  readonly purchases: ICustomerPurchases[] = [];

  find(userIds: readonly number[]): Promise<ICustomerPurchases[]> {
    return Promise.resolve(this.purchases.filter(({ userId }) => userIds.includes(userId)));
  }

  listBuyers({
    minOrders,
    afterUserId,
    limit,
  }: Parameters<IPurchaseSource['listBuyers']>[0]): Promise<ICustomerPurchases[]> {
    const buyers = this.purchases
      .filter(({ userId, completedOrders }) => userId > afterUserId && completedOrders >= minOrders)
      .toSorted((a, b) => a.userId - b.userId);
    return Promise.resolve(buyers.slice(0, limit));
  }
}
