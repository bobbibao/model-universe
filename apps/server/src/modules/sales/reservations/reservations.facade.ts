import { Injectable } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { FollowDeadlinesCommand } from './application/commands/follow-deadlines/follow-deadlines.command.js';
import type { IHoldView } from './application/queries/hold.view.js';
import { ListOwnHoldsQuery } from './application/queries/list-own-holds/list-own-holds.query.js';

/** What other modules and the worker may ask of holds. They follow their orders through `orders.*.v1` events. */
@Injectable()
export class ReservationsFacade {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  /** The holds of one customer, the newest first. */
  listOfCustomer(customerUserId: number): Promise<IHoldView[]> {
    return this.queryBus.execute(new ListOwnHoldsQuery(customerUserId));
  }

  /** The minute job: ends holds past their deadline and reminds customers before it. */
  followDeadlines(): Promise<void> {
    return this.commandBus.execute(new FollowDeadlinesCommand());
  }
}
