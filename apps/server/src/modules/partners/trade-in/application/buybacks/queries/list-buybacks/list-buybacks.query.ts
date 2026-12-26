import { Query } from '@nestjs/cqrs';
import type { IBuybackSummary } from '../buyback.view.js';

/** The newest hundred requests of one customer, or of everybody for staff. */
export class ListBuybacksQuery extends Query<IBuybackSummary[]> {
  constructor(readonly ownerUserId?: number) {
    super();
  }
}
