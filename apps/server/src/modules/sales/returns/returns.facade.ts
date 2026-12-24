import { Injectable } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { GetReturnOptionsQuery } from './application/queries/get-return-options/get-return-options.query.js';
import type { IReturnOptionsView } from './application/queries/return.view.js';

/** What other modules may ask of returns. */
@Injectable()
export class ReturnsFacade {
  constructor(private readonly queryBus: QueryBus) {}

  /** What this customer can still return of an order; somebody else's order is "not found". */
  getOptions(orderId: number, customerUserId: number): Promise<IReturnOptionsView> {
    return this.queryBus.execute(new GetReturnOptionsQuery(orderId, customerUserId));
  }
}
