import { Query } from '@nestjs/cqrs';
import type { IPawnSummary } from '../pawn.view.js';

/** The newest hundred contracts of one customer, or of everybody for staff. */
export class ListPawnsQuery extends Query<IPawnSummary[]> {
  constructor(readonly ownerUserId?: number) {
    super();
  }
}
