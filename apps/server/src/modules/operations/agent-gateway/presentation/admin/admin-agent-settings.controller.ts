import { Body, Controller, Get, HttpCode, Put } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { ChangeAgentSettingCommand } from '../../application/settings/commands/change-agent-setting/change-agent-setting.command.js';
import {
  GetAgentSettingsQuery,
  type IAgentSettingsView,
} from '../../application/settings/queries/get-agent-settings/get-agent-settings.query.js';
import {
  agentSettingsResponseSchema,
  type ChangeAgentSettingDto,
  changeAgentSettingSchema,
} from '../dto/agent-setting.dto.js';

@ApiTags('agent')
@RequirePermission('agent:manage')
@Controller({ path: 'admin/agent/settings', version: '1' })
export class AdminAgentSettingsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @RequirePermission('agent:read')
  @ApiOperation({ summary: 'What the owner lets the agent do, what it aims at, and the latest changes' })
  @ApiOkResponse({ standardSchema: agentSettingsResponseSchema })
  get(): Promise<IAgentSettingsView> {
    return this.queryBus.execute(new GetAgentSettingsQuery());
  }

  @Put()
  @HttpCode(204)
  @ApiOperation({ summary: 'Change one setting; more freedom for the agent has to be earned' })
  @ApiNoContentResponse()
  change(
    @Body({ schema: changeAgentSettingSchema }) wish: ChangeAgentSettingDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new ChangeAgentSettingCommand(wish, userId));
  }
}
