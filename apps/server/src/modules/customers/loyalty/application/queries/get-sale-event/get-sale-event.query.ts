import { Query } from '@nestjs/cqrs';
import type { ISaleEventView } from '../sale-event.view.js';

/** One sale for its own page, also before it starts and after it ended. */
export class GetSaleEventQuery extends Query<ISaleEventView> {
  constructor(readonly eventId: number) {
    super();
  }
}
