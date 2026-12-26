import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IPrintBatch, NewPrintBatch } from '../../../domain/labels/print-batch.js';

export interface IPrintBatchRepository {
  add(batch: NewPrintBatch, transaction: ITransaction): Promise<IPrintBatch>;
  find(id: number): Promise<IPrintBatch | null>;
  /** The newest first. */
  listLatest(limit: number): Promise<IPrintBatch[]>;
}

export const PRINT_BATCH_REPOSITORY = Symbol('PRINT_BATCH_REPOSITORY');
