import { Query } from '@nestjs/cqrs';
import type { IListingSummary } from '../listing.view.js';

export interface IListingList {
  readonly rows: readonly IListingSummary[];
  readonly count: number;
}

export class ListListingsQuery extends Query<IListingList> {
  constructor(
    readonly offset: number,
    /** Set for a seller, who sees only their own; an admin sees every seller's, those waiting for a review first. */
    readonly sellerUserId?: number,
  ) {
    super();
  }
}
