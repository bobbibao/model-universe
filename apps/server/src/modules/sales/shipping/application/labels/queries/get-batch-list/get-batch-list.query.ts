import { Query } from '@nestjs/cqrs';

/** The parcels of a batch as a CSV file, to tick them off when the carriers come. */
export class GetBatchListQuery extends Query<string> {
  constructor(readonly batchId: number) {
    super();
  }
}
