import { Query } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import type { IAgentActionSearch, IAgentActionView } from '../../ports/agent-action.repository.interface.js';

/** Everything the agent wrote, with who allowed it. */
export class ListAgentActionsQuery extends Query<IPage<IAgentActionView>> {
  constructor(readonly search: IAgentActionSearch) {
    super();
  }
}
