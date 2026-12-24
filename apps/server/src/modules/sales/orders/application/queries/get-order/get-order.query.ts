import { Query } from '@nestjs/cqrs';
import type { IAdminOrderView } from '../order.view.js';

/** One order with everything staff know about it. */
export class GetOrderQuery extends Query<IAdminOrderView> {
  constructor(readonly orderId: number) {
    super();
  }
}
