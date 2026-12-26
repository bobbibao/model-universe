import { randomUUID } from 'node:crypto';
import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { RevertAgentActionCommand } from '../../application/actions/commands/revert-agent-action/revert-agent-action.command.js';
import type { IAgentActionView } from '../../application/actions/ports/agent-action.repository.interface.js';
import { ListAgentActionsQuery } from '../../application/actions/queries/list-agent-actions/list-agent-actions.query.js';
import { type IAgentAnswer, type IAgentContext, REVERT } from '../../domain/actions/agent-request.js';
import { requestHash } from '../../domain/actions/request-hash.js';
import {
  agentActionPageResponseSchema,
  type ListAgentActionsDto,
  listAgentActionsSchema,
  revertedActionResponseSchema,
} from '../dto/agent-action.dto.js';

/** The agent has no part in it. */
const NO_CONTEXT: IAgentContext = {
  threadId: null,
  runId: null,
  optionId: null,
  actionId: null,
  stepNo: null,
  riskTier: null,
  modelProfile: null,
  promptVersion: null,
};

@ApiTags('agent')
@RequirePermission('agent:manage')
@Controller({ path: 'admin/agent/actions', version: '1' })
export class AdminAgentActionsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @RequirePermission('agent:read')
  @ApiOperation({ summary: 'What the agent changed and who allowed it, the latest first' })
  @ApiOkResponse({ standardSchema: agentActionPageResponseSchema })
  list(@Query({ schema: listAgentActionsSchema }) search: ListAgentActionsDto): Promise<IPage<IAgentActionView>> {
    return this.queryBus.execute(new ListAgentActionsQuery(search));
  }

  @Post(':key/revert')
  @HttpCode(200)
  @ApiOperation({ summary: 'Take back what the agent did; a second time changes nothing' })
  @ApiOkResponse({ standardSchema: revertedActionResponseSchema })
  revert(@Param('key') key: string, @CurrentActor() { userId }: IActor): Promise<IAgentAnswer> {
    const request = {
      endpoint: REVERT,
      idempotencyKey: `admin-revert:${randomUUID()}`,
      requestHash: requestHash(REVERT, { of_key: key }),
      context: NO_CONTEXT,
      traceId: null,
    };
    return this.commandBus.execute(new RevertAgentActionCommand(request, key, userId));
  }
}
