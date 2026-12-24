import { Query } from '@nestjs/cqrs';
import type { IBuybackView } from '../buyback.view.js';

/** One request with its history. Without an owner it is for an admin, who also sees the customer and the listing. */
export class GetBuybackQuery extends Query<IBuybackView> {
  constructor(
    readonly requestId: number,
    readonly ownerUserId?: number,
  ) {
    super();
  }
}
