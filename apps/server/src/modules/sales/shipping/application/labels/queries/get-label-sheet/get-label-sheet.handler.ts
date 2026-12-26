import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DELIVERY_SETTINGS, type IDeliverySettings } from '../../../settings/ports/delivery-settings.interface.js';
import { type ILabelPrinter, LABEL_PRINTER } from '../../ports/label-printer.interface.js';
import { PrintBatches } from '../../services/print.batches.js';
import { GetLabelSheetQuery } from './get-label-sheet.query.js';

@QueryHandler(GetLabelSheetQuery)
export class GetLabelSheetHandler implements IQueryHandler<GetLabelSheetQuery> {
  constructor(
    @Inject(DELIVERY_SETTINGS) private readonly settings: IDeliverySettings,
    @Inject(LABEL_PRINTER) private readonly printer: ILabelPrinter,
    private readonly batches: PrintBatches,
  ) {}

  async execute({ batchId }: GetLabelSheetQuery): Promise<Buffer> {
    const [{ batch, labels }, origin] = await Promise.all([this.batches.read(batchId), this.settings.findOrigin()]);
    return this.printer.toPdf({ title: `Nhãn giao hàng – đợt in #${batchId}`, size: batch.size, labels, origin });
  }
}
