import { Body, Controller, Get, HttpCode, Param, Put, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { SetAgentTaskStatusCommand } from '../../application/actions/commands/set-agent-task-status/set-agent-task-status.command.js';
import type { IAgentTaskView } from '../../application/actions/ports/agent-task.repository.interface.js';
import { ListAgentTasksQuery } from '../../application/actions/queries/list-agent-tasks/list-agent-tasks.query.js';
import {
  agentTaskPageResponseSchema,
  type ListAgentTasksDto,
  listAgentTasksSchema,
  type SetAgentTaskStatusDto,
  setAgentTaskStatusSchema,
} from '../dto/agent-task.dto.js';

@ApiTags('agent')
@RequirePermission('agent:read')
@Controller({ path: 'admin/agent/tasks', version: '1' })
export class AdminAgentTasksController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'What the agent asks people to do, open tasks first' })
  @ApiOkResponse({ standardSchema: agentTaskPageResponseSchema })
  list(@Query({ schema: listAgentTasksSchema }) search: ListAgentTasksDto): Promise<IPage<IAgentTaskView>> {
    return this.queryBus.execute(new ListAgentTasksQuery(search));
  }

  @Put(':id/status')
  @HttpCode(204)
  @RequirePermission('agent:work')
  @ApiOperation({ summary: 'Finish a task, or open it again' })
  @ApiNoContentResponse()
  setStatus(
    @Param('id', { schema: idSchema }) id: number,
    @Body({ schema: setAgentTaskStatusSchema }) { status }: SetAgentTaskStatusDto,
  ): Promise<void> {
    return this.commandBus.execute(new SetAgentTaskStatusCommand(id, status));
  }
}
