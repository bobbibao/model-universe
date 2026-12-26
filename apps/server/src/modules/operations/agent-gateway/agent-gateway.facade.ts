import { Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { LearnFromCustomersCommand } from './application/assistant/commands/learn-from-customers/learn-from-customers.command.js';
import { PruneCustomerMemoryCommand } from './application/assistant/commands/prune-customer-memory/prune-customer-memory.command.js';
import { TeachAssistantCommand } from './application/assistant/commands/teach-assistant/teach-assistant.command.js';
import { TellOutcomesCommand } from './application/assistant/commands/tell-outcomes/tell-outcomes.command.js';

/** What the worker asks of the agent gateway. */
@Injectable()
export class AgentGatewayFacade {
  constructor(private readonly commandBus: CommandBus) {}

  /** The minute job: what customers told the assistant about themselves. */
  learnFromCustomers(): Promise<void> {
    return this.commandBus.execute(new LearnFromCustomersCommand());
  }

  /** The job every few minutes: which answers of the assistant helped. */
  tellOutcomes(): Promise<void> {
    return this.commandBus.execute(new TellOutcomesCommand());
  }

  /** The daily job: the assistant learns answers it can give without a model, when an admin lets it. */
  teachAssistant(): Promise<void> {
    return this.commandBus.execute(new TeachAssistantCommand());
  }

  /** The hourly job: nothing is remembered longer than an admin allows. */
  pruneCustomerMemory(): Promise<void> {
    return this.commandBus.execute(new PruneCustomerMemoryCommand());
  }
}
