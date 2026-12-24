import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  type IReconciliation,
  type IReconciliationRepository,
  RECONCILIATION_REPOSITORY,
} from '../../ports/reconciliation.repository.interface.js';
import { ListReconciliationsQuery } from './list-reconciliations.query.js';

@QueryHandler(ListReconciliationsQuery)
export class ListReconciliationsHandler implements IQueryHandler<ListReconciliationsQuery> {
  constructor(@Inject(RECONCILIATION_REPOSITORY) private readonly reconciliations: IReconciliationRepository) {}

  execute(): Promise<IReconciliation[]> {
    return this.reconciliations.listLatest(60);
  }
}
