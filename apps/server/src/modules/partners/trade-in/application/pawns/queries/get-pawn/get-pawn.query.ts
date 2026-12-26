import { Query } from '@nestjs/cqrs';
import type { IPawnView } from '../pawn.view.js';

/** One contract with its history and balance. Without an owner it is for an admin, who also sees the customer. */
export class GetPawnQuery extends Query<IPawnView> {
  constructor(
    readonly requestId: number,
    readonly ownerUserId?: number,
  ) {
    super();
  }
}
