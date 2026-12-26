import { Query } from '@nestjs/cqrs';
import type { IListingView } from '../listing.view.js';

export class GetListingQuery extends Query<IListingView> {
  constructor(
    readonly listingId: number,
    /** Set for a seller, who sees only their own; an admin sees who offers it. */
    readonly sellerUserId?: number,
  ) {
    super();
  }
}
