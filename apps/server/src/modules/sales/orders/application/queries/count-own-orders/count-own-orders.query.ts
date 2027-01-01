import { Query } from '@nestjs/cqrs';
import type { OrderTab } from '../../ports/order.reader.interface.js';

export type OrderCounts = Readonly<Record<OrderTab, number>>;

/** How many orders each tab holds; `returns` counts only those where the shop still has to answer or to pay back. */
export class CountOwnOrdersQuery extends Query<OrderCounts> {
  constructor(readonly customerUserId: number) {
    super();
  }
}
