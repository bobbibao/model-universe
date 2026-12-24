import { randomUUID } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { type IShipmentRepository, SHIPMENT_REPOSITORY } from '../../ports/shipment.repository.interface.js';
import { ShipmentRecorder } from '../../services/shipment.recorder.js';
import { CorrectShipmentCommand } from './correct-shipment.command.js';

@CommandHandler(CorrectShipmentCommand)
export class CorrectShipmentHandler implements ICommandHandler<CorrectShipmentCommand> {
  constructor(
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    private readonly recorder: ShipmentRecorder,
  ) {}

  async execute({ orderId, shipmentId, status, reason, staffUserId }: CorrectShipmentCommand): Promise<void> {
    const shipment = await this.shipments.find(shipmentId);
    if (shipment?.props.orderId !== orderId) throw new NotFoundError('The requested record was not found.');
    if (reason === null && (shipment.isLive || status === 'DELIVERY_FAILED'))
      throw new InvalidRequestError('Say why the status of the carrier is not right, or why the delivery failed.', {
        reason: 'CORRECTION_REASON',
      });
    await this.recorder.record(shipment, {
      eventId: `corrected:${shipmentId}:${randomUUID()}`,
      status,
      reason,
      carrierStatus: null,
      actorUserId: staffUserId,
      details: {},
      apply: (locked) => {
        locked.requireBookingDone(new Date());
        locked.correct(status, reason);
        return status;
      },
    });
  }
}
