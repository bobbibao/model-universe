import { Query } from '@nestjs/cqrs';
import type { IReturnOptionsView } from '../return.view.js';

/** What a customer can still return of an order, and the returns of it so far. */
export class GetReturnOptionsQuery extends Query<IReturnOptionsView> {
  constructor(
    readonly orderId: number,
    readonly customerUserId: number,
  ) {
    super();
  }
}
