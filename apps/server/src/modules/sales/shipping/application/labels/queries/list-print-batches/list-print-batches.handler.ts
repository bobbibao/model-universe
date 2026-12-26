import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { IdentityFacade } from '../../../../../../customers/identity/index.js';
import { type IPrintBatchRepository, PRINT_BATCH_REPOSITORY } from '../../ports/print-batch.repository.interface.js';
import { type IPrintBatchView, ListPrintBatchesQuery } from './list-print-batches.query.js';

const LIMIT = 30;

@QueryHandler(ListPrintBatchesQuery)
export class ListPrintBatchesHandler implements IQueryHandler<ListPrintBatchesQuery> {
  constructor(
    @Inject(PRINT_BATCH_REPOSITORY) private readonly batches: IPrintBatchRepository,
    private readonly identity: IdentityFacade,
  ) {}

  async execute(): Promise<IPrintBatchView[]> {
    const batches = await this.batches.listLatest(LIMIT);
    const names = await this.identity.namesOf([...new Set(batches.map(({ createdByUserId }) => createdByUserId))]);
    return batches.map(({ id, size, labelCount, reprintCount, createdAt, createdByUserId }) => ({
      ...{ id, size, labelCount, reprintCount, createdAt },
      createdBy: names.get(createdByUserId) ?? null,
    }));
  }
}
