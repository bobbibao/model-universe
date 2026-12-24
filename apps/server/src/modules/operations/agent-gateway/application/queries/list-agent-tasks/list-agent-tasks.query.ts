import { Query } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import type { IAgentTaskSearch, IAgentTaskView } from '../../ports/agent-task.repository.interface.js';

/** What the agent asks people to do. */
export class ListAgentTasksQuery extends Query<IPage<IAgentTaskView>> {
  constructor(readonly search: IAgentTaskSearch) {
    super();
  }
}
