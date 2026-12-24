import { Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { FollowDeadlinesCommand } from './application/commands/follow-deadlines/follow-deadlines.command.js';

/** What the worker may ask of holds. They follow their orders through `orders.*.v1` events. */
@Injectable()
export class ReservationsFacade {
  constructor(private readonly commandBus: CommandBus) {}

  /** The minute job: ends holds past their deadline and reminds customers before it. */
  followDeadlines(): Promise<void> {
    return this.commandBus.execute(new FollowDeadlinesCommand());
  }
}
