import { Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { LearnFromCustomersCommand } from './application/commands/learn-from-customers/learn-from-customers.command.js';
import { PruneCustomerMemoryCommand } from './application/commands/prune-customer-memory/prune-customer-memory.command.js';

/** What the worker asks of the agent gateway. */
@Injectable()
export class AgentGatewayFacade {
  constructor(private readonly commandBus: CommandBus) {}

  /** The minute job: what customers told the assistant about themselves. */
  learnFromCustomers(): Promise<void> {
    return this.commandBus.execute(new LearnFromCustomersCommand());
  }

  /** The hourly job: nothing is remembered longer than an admin allows. */
  pruneCustomerMemory(): Promise<void> {
    return this.commandBus.execute(new PruneCustomerMemoryCommand());
  }
}
