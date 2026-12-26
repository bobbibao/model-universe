import { Query } from '@nestjs/cqrs';
import type { IPrintBatch } from '../../../../domain/labels/print-batch.js';

export interface IPrintBatchView extends Omit<IPrintBatch, 'shipmentIds' | 'createdByUserId'> {
  /** `null` for an account that is gone. */
  readonly createdBy: string | null;
}

/** The latest batches, the newest first. */
export class ListPrintBatchesQuery extends Query<IPrintBatchView[]> {}
