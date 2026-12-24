import { Query } from '@nestjs/cqrs';
import type { IAdminHoldView } from '../hold.view.js';

/** The holds of the shop: the newest first, or only the overdue ones, the longest first. */
export class ListHoldsQuery extends Query<IAdminHoldView[]> {
  constructor(readonly isOverdueOnly: boolean) {
    super();
  }
}
