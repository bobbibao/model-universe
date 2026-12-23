import { Query } from '@nestjs/cqrs';
import type { IOwnOrderView } from '../order.view.js';

/** An order as its customer sees it; someone else's is "not found". */
export class GetOwnOrderQuery extends Query<IOwnOrderView> {
  constructor(
    readonly orderId: number,
    readonly customerUserId: number,
  ) {
    super();
  }
}
