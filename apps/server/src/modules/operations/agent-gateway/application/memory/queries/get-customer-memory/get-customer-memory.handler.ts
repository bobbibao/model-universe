import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { CUSTOMER_DATA } from '../../../../domain/settings/saved-setting.js';
import {
  AGENT_SETTINGS_REPOSITORY,
  type IAgentSettingsRepository,
} from '../../../settings/ports/agent-settings.repository.interface.js';
import {
  CUSTOMER_MEMORY_REPOSITORY,
  type ICustomerMemoryRepository,
} from '../../ports/customer-memory.repository.interface.js';
import { GetCustomerMemoryQuery, type ICustomerMemoryView } from './get-customer-memory.query.js';

@QueryHandler(GetCustomerMemoryQuery)
export class GetCustomerMemoryHandler implements IQueryHandler<GetCustomerMemoryQuery> {
  constructor(
    @Inject(AGENT_SETTINGS_REPOSITORY) private readonly settings: IAgentSettingsRepository,
    @Inject(CUSTOMER_MEMORY_REPOSITORY) private readonly repository: ICustomerMemoryRepository,
  ) {}

  async execute({ userId }: GetCustomerMemoryQuery): Promise<ICustomerMemoryView> {
    const [{ values }, facts] = await Promise.all([this.settings.readAll(), this.repository.listFacts(userId)]);
    const memory = values['assistant.memory'];
    return { used: CUSTOMER_DATA.filter((kind) => memory.enabled && memory.categories[kind]), facts };
  }
}
