import { Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ExpireCheckoutsCommand } from './application/commands/expire-checkouts/expire-checkouts.command.js';

/** What the worker may ask of checkout. */
@Injectable()
export class CheckoutFacade {
  constructor(private readonly commandBus: CommandBus) {}

  /** The minute job: gives back the stock of unpaid checkouts whose time is over. */
  expireOverdue(): Promise<void> {
    return this.commandBus.execute(new ExpireCheckoutsCommand());
  }
}
