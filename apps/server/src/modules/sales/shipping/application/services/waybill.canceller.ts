import { Inject, Injectable } from '@nestjs/common';
import { ConflictError } from '#common/domain/errors.js';
import type { Shipment } from '../../domain/shipment.entity.js';
import { CARRIER_GATEWAY, type ICarrierGateway } from '../ports/carrier-gateway.interface.js';
import { ShipmentRecorder } from './shipment.recorder.js';

/** Takes a waybill back while the parcel is still at the shop. */
@Injectable()
export class WaybillCanceller {
  constructor(
    @Inject(CARRIER_GATEWAY) private readonly carriers: ICarrierGateway,
    private readonly recorder: ShipmentRecorder,
  ) {}

  /** The carrier first: a waybill cancelled only here would still bring a courier. Never inside a transaction. */
  async cancel(shipment: Shipment, reason: string, actorUserId: number | null): Promise<void> {
    const { id, trackingNumber } = shipment.props;
    if (shipment.isBeingBooked(new Date()))
      throw new ConflictError('The carrier is making this waybill now. Try again in two minutes.', {
        reason: 'WAYBILL_IN_PROGRESS',
        isRetryable: true,
      });
    if (!shipment.isAtShop)
      throw new ConflictError('The carrier has the parcel already.', { reason: 'SHIPMENT_PICKED_UP' });
    if (shipment.isLive && trackingNumber !== null) await this.carriers.cancel(trackingNumber);
    await this.recorder.record(shipment, {
      eventId: `cancelled:${id}`,
      status: 'CANCELLED',
      reason,
      carrierStatus: null,
      actorUserId,
      details: {},
      apply: (locked) => {
        // The carrier may have told us first.
        if (locked.props.status === 'CANCELLED') return null;
        locked.correct('CANCELLED', reason);
        return 'CANCELLED';
      },
    });
  }
}
