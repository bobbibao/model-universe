import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import {
  AGENT_ACTION_REPOSITORY,
  type IAgentActionRepository,
  type IAgentActionView,
} from '../../ports/agent-action.repository.interface.js';
import { ListAgentActionsQuery } from './list-agent-actions.query.js';

@QueryHandler(ListAgentActionsQuery)
export class ListAgentActionsHandler implements IQueryHandler<ListAgentActionsQuery> {
  constructor(@Inject(AGENT_ACTION_REPOSITORY) private readonly actions: IAgentActionRepository) {}

  execute({ search }: ListAgentActionsQuery): Promise<IPage<IAgentActionView>> {
    return this.actions.search(search);
  }
}
