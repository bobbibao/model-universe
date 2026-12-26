import { Query } from '@nestjs/cqrs';
import type { IAdminOrderDetailView } from '../order.view.js';

/** One order with everything staff know about it. */
export class GetOrderQuery extends Query<IAdminOrderDetailView> {
  constructor(readonly orderId: number) {
    super();
  }
}
