import { Query } from '@nestjs/cqrs';
import type { ICheckoutView } from '../checkout.view.js';

/** The customer's checkouts that still wait for their payment. */
export class ListOpenCheckoutsQuery extends Query<ICheckoutView[]> {
  constructor(readonly customerUserId: number) {
    super();
  }
}
