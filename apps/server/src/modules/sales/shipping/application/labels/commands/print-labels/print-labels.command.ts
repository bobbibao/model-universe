import { Command } from '@nestjs/cqrs';
import type { IPrintBatch, LabelSize } from '../../../../domain/labels/print-batch.js';

/** Notes that these labels are printed now, and answers with the batch to download. */
export class PrintLabelsCommand extends Command<IPrintBatch> {
  constructor(
    readonly staffUserId: number,
    readonly shipmentIds: readonly number[],
    readonly size: LabelSize,
  ) {
    super();
  }
}
