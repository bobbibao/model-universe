import { Query } from '@nestjs/cqrs';
import type { IOwnShipmentView } from '../shipment.view.js';

/** The parcels of a customer's own order. */
export class GetOwnShipmentsQuery extends Query<IOwnShipmentView[]> {
  constructor(
    readonly orderId: number,
    readonly customerUserId: number,
  ) {
    super();
  }
}
