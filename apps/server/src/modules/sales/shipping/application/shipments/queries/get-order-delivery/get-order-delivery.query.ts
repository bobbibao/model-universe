import { Query } from '@nestjs/cqrs';
import type { IOrderDeliveryView } from '../shipment.view.js';

/** How an order is packed and where its parcels are, for staff. */
export class GetOrderDeliveryQuery extends Query<IOrderDeliveryView> {
  constructor(readonly orderId: number) {
    super();
  }
}
