import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { type IShipmentRepository, SHIPMENT_REPOSITORY } from '../../ports/shipment.repository.interface.js';
import { WaybillCanceller } from '../../services/waybill.canceller.js';
import { CancelWaybillCommand } from './cancel-waybill.command.js';

@CommandHandler(CancelWaybillCommand)
export class CancelWaybillHandler implements ICommandHandler<CancelWaybillCommand> {
  constructor(
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    private readonly canceller: WaybillCanceller,
  ) {}

  async execute({ orderId, shipmentId, reason, staffUserId }: CancelWaybillCommand): Promise<void> {
    const shipment = await this.shipments.find(shipmentId);
    if (shipment?.props.orderId !== orderId) throw new NotFoundError('The requested record was not found.');
    await this.canceller.cancel(shipment, reason, staffUserId);
  }
}
