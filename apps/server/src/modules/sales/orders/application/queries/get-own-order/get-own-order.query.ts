import { Query } from '@nestjs/cqrs';
import type { IOrderView } from '../order.view.js';

/** An order as its customer sees it; someone else's is "not found". */
export class GetOwnOrderQuery extends Query<IOrderView> {
  constructor(
    readonly orderId: number,
    readonly customerUserId: number,
  ) {
    super();
  }
}
