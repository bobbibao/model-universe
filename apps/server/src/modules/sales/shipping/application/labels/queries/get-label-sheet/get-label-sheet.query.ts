import { Query } from '@nestjs/cqrs';

/** The labels of a batch as one PDF. */
export class GetLabelSheetQuery extends Query<Buffer> {
  constructor(readonly batchId: number) {
    super();
  }
}
