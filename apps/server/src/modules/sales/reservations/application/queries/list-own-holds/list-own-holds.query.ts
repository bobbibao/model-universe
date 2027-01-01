import { Query } from '@nestjs/cqrs';
import type { IHoldView } from '../hold.view.js';

/** The holds of one customer, the newest first. */
export class ListOwnHoldsQuery extends Query<IHoldView[]> {
  constructor(readonly customerUserId: number) {
    super();
  }
}
