import { Injectable } from '@nestjs/common';
import { UnavailableError } from '#common/domain/errors.js';
import type { ICustomerPurchases, IPurchaseSource } from '../ports/purchase-source.interface.js';

const BATCH_SIZE = 1000;

@Injectable()
export class PurchaseRegistry {
  private source: IPurchaseSource | null = null;

  get isAvailable(): boolean {
    return this.source !== null;
  }

  register(source: IPurchaseSource): void {
    if (this.source) throw new Error('The source of purchases is already registered.');
    this.source = source;
  }

  /** `null` when no module knows, which is not the same as no purchases. */
  async find(userIds: readonly number[]): Promise<ReadonlyMap<number, ICustomerPurchases> | null> {
    if (!this.source) return null;
    const purchases = userIds.length > 0 ? await this.source.find(userIds) : [];
    return new Map(purchases.map((entry) => [entry.userId, entry]));
  }

  /** Accounts with at least `minOrders` delivered orders, a batch at a time. */
  async *buyers(minOrders: number): AsyncGenerator<Awaited<ReturnType<IPurchaseSource['listBuyers']>>> {
    if (!this.source)
      throw new UnavailableError('Purchases are not available yet.', { reason: 'PURCHASES_UNAVAILABLE' });
    let afterUserId: number | undefined = 0;
    while (afterUserId !== undefined) {
      const batch = await this.source.listBuyers({ minOrders, afterUserId, limit: BATCH_SIZE });
      yield batch;
      afterUserId = batch.length < BATCH_SIZE ? undefined : batch.at(-1)?.userId;
    }
  }
}
