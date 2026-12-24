import { Query } from '@nestjs/cqrs';
import type { IReconciliation } from '../../ports/reconciliation.repository.interface.js';

/** The reports of the last 60 days, the latest first. */
export class ListReconciliationsQuery extends Query<IReconciliation[]> {}
