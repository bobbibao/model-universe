import { Query } from '@nestjs/cqrs';
import type { IListingGuaranteesView } from '../guarantee.view.js';

export class GetGuaranteesQuery extends Query<IListingGuaranteesView> {
  constructor(
    readonly listingId: number,
    /** Set for a seller, who sees only their own. */
    readonly sellerUserId?: number,
  ) {
    super();
  }
}
