import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { stringify } from 'csv-stringify/sync';
import type { IParcelLabel } from '../../../../domain/labels/print-batch.js';
import { PrintBatches } from '../../services/print.batches.js';
import { GetBatchListQuery } from './get-batch-list.query.js';

const COLUMNS: Readonly<Record<string, (label: IParcelLabel) => string | number | null>> = {
  'Mã đơn': ({ orderCode }) => orderCode,
  Kiện: ({ parcelIndex, parcelCount }) => `Kiện ${parcelIndex}/${parcelCount}`,
  Thùng: ({ cartonCode }) => cartonCode,
  'Đơn vị vận chuyển': ({ carrierName }) => carrierName,
  'Mã vận đơn': ({ carrierCode }) => carrierCode,
  'Người nhận': ({ recipientName }) => recipientName,
  'Điện thoại': ({ phone }) => phone,
  'Địa chỉ': ({ address }) => address,
  'Thu hộ (VND)': ({ codAmountVnd }) => codAmountVnd,
  'Sản phẩm': ({ items }) => items.map(({ name, quantity }) => `${name} x${quantity}`).join('; '),
  'Ghi chú': ({ note }) => note,
};

@QueryHandler(GetBatchListQuery)
export class GetBatchListHandler implements IQueryHandler<GetBatchListQuery> {
  constructor(private readonly batches: PrintBatches) {}

  async execute({ batchId }: GetBatchListQuery): Promise<string> {
    const { labels } = await this.batches.read(batchId);
    const read = Object.values(COLUMNS);
    return stringify([Object.keys(COLUMNS), ...labels.map((label) => read.map((column) => column(label)))], {
      // Excel reads Vietnamese letters only with this mark.
      bom: true,
      quoted: true,
      quoted_empty: true,
      record_delimiter: 'windows',
      // Customers write names and notes; a spreadsheet must not run them.
      escape_formulas: true,
    });
  }
}
