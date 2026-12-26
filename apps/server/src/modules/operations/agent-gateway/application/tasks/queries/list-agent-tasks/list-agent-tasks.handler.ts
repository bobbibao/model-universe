import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import {
  AGENT_TASK_REPOSITORY,
  type IAgentTaskRepository,
  type IAgentTaskView,
} from '../../ports/agent-task.repository.interface.js';
import { ListAgentTasksQuery } from './list-agent-tasks.query.js';

@QueryHandler(ListAgentTasksQuery)
export class ListAgentTasksHandler implements IQueryHandler<ListAgentTasksQuery> {
  constructor(@Inject(AGENT_TASK_REPOSITORY) private readonly tasks: IAgentTaskRepository) {}

  execute({ search }: ListAgentTasksQuery): Promise<IPage<IAgentTaskView>> {
    return this.tasks.search(search);
  }
}
