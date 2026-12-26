import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  AGENT_SETTINGS_REPOSITORY,
  type IAgentSettingsRepository,
} from '../../../settings/ports/agent-settings.repository.interface.js';
import {
  CUSTOMER_MEMORY_REPOSITORY,
  type ICustomerMemoryRepository,
} from '../../ports/customer-memory.repository.interface.js';
import { PruneCustomerMemoryCommand } from './prune-customer-memory.command.js';

const DAY_MS = 86_400_000;

@CommandHandler(PruneCustomerMemoryCommand)
export class PruneCustomerMemoryHandler implements ICommandHandler<PruneCustomerMemoryCommand> {
  constructor(
    @Inject(AGENT_SETTINGS_REPOSITORY) private readonly settings: IAgentSettingsRepository,
    @Inject(CUSTOMER_MEMORY_REPOSITORY) private readonly repository: ICustomerMemoryRepository,
  ) {}

  async execute(): Promise<void> {
    const { values } = await this.settings.readAll();
    const { retention_days: days } = values['assistant.memory'];
    if (days !== null) await this.repository.removeFactsBefore(new Date(Date.now() - days * DAY_MS));
  }
}
