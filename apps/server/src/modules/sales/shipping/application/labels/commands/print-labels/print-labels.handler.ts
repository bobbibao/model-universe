import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import type { IPrintBatch } from '../../../../domain/labels/print-batch.js';
import { type IPrintBatchRepository, PRINT_BATCH_REPOSITORY } from '../../ports/print-batch.repository.interface.js';
import {
  type IShipmentRepository,
  SHIPMENT_REPOSITORY,
} from '../../../shipments/ports/shipment.repository.interface.js';
import { PrintLabelsCommand } from './print-labels.command.js';

@CommandHandler(PrintLabelsCommand)
export class PrintLabelsHandler implements ICommandHandler<PrintLabelsCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    @Inject(PRINT_BATCH_REPOSITORY) private readonly batches: IPrintBatchRepository,
  ) {}

  execute({ staffUserId, shipmentIds: chosen, size }: PrintLabelsCommand): Promise<IPrintBatch> {
    const shipmentIds = [...new Set(chosen)];
    return this.unitOfWork.run(async (transaction) => {
      const shipments = await this.shipments.lockAll(shipmentIds, transaction);
      if (shipments.length !== shipmentIds.length) throw new NotFoundError('A chosen waybill no longer exists.');
      const gone = shipments.filter(({ isAtShop }) => !isAtShop);
      if (gone.length > 0)
        throw new ConflictError(
          `These parcels are no longer at the shop: ${gone.map(({ props }) => props.shopCode).join(', ')}. Refresh the list.`,
          { reason: 'LABEL_NOT_PRINTABLE' },
        );
      const batch = await this.batches.add(
        {
          createdByUserId: staffUserId,
          shipmentIds,
          size,
          labelCount: shipmentIds.length,
          reprintCount: shipments.filter(({ props }) => props.printedAt !== null).length,
        },
        transaction,
      );
      await this.shipments.markPrinted(shipmentIds, batch.id, new Date(), transaction);
      return batch;
    });
  }
}
