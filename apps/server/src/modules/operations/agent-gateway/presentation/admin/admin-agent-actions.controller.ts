import { Controller, Get, Query } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IAgentActionView } from '../../application/ports/agent-action.repository.interface.js';
import { ListAgentActionsQuery } from '../../application/queries/list-agent-actions/list-agent-actions.query.js';
import { agentActionPageResponseSchema, type ListAgentActionsDto, listAgentActionsSchema } from './agent-action.dto.js';

@ApiTags('agent')
@RequirePermission('agent:manage')
@Controller({ path: 'admin/agent/actions', version: '1' })
export class AdminAgentActionsController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @ApiOperation({ summary: 'What the agent changed and who allowed it, the latest first' })
  @ApiOkResponse({ standardSchema: agentActionPageResponseSchema })
  list(@Query({ schema: listAgentActionsSchema }) search: ListAgentActionsDto): Promise<IPage<IAgentActionView>> {
    return this.queryBus.execute(new ListAgentActionsQuery(search));
  }
}
