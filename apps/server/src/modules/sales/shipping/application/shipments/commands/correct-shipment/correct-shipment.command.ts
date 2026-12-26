import { Command } from '@nestjs/cqrs';
import type { ShipmentStatus } from '../../../../domain/shipments/shipment.entity.js';

/** The carrier reports a wrong status, or staff play the carrier of a simulated waybill. */
export class CorrectShipmentCommand extends Command<void> {
  constructor(
    readonly orderId: number,
    readonly shipmentId: number,
    readonly status: ShipmentStatus,
    readonly reason: string | null,
    readonly staffUserId: number,
  ) {
    super();
  }
}
