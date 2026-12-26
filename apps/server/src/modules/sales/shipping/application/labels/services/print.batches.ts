import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError } from '#common/domain/errors.js';
import type { IParcelLabel, IPrintBatch } from '../../../domain/labels/print-batch.js';
import { type IPrintBatchRepository, PRINT_BATCH_REPOSITORY } from '../ports/print-batch.repository.interface.js';
import { type IShipmentRepository, SHIPMENT_REPOSITORY } from '../../shipments/ports/shipment.repository.interface.js';
import { ParcelLabels } from './parcel.labels.js';

export interface IReadBatch {
  readonly batch: IPrintBatch;
  readonly labels: readonly IParcelLabel[];
}

@Injectable()
export class PrintBatches {
  constructor(
    @Inject(PRINT_BATCH_REPOSITORY) private readonly batches: IPrintBatchRepository,
    @Inject(SHIPMENT_REPOSITORY) private readonly shipments: IShipmentRepository,
    private readonly labels: ParcelLabels,
  ) {}

  /** The labels say what is known now: a carrier can give a parcel its code after the first print. */
  async read(batchId: number): Promise<IReadBatch> {
    const batch = await this.batches.find(batchId);
    if (!batch) throw new NotFoundError('The requested record was not found.');
    return { batch, labels: await this.labels.of(await this.shipments.list(batch.shipmentIds)) };
  }
}
