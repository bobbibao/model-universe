import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { SwitchReflexCommand } from '../../application/assistant/commands/switch-reflex/switch-reflex.command.js';
import type { IReflex } from '../../application/assistant/ports/reflex-book.interface.js';
import {
  GetAssistantOverviewQuery,
  type IAssistantOverview,
} from '../../application/assistant/queries/get-assistant-overview/get-assistant-overview.query.js';
import { ListReflexesQuery } from '../../application/assistant/queries/list-reflexes/list-reflexes.query.js';
import {
  assistantOverviewResponseSchema,
  overviewQuerySchema,
  reflexIdSchema,
  reflexListResponseSchema,
  reflexResponseSchema,
  switchReflexSchema,
} from '../dto/assistant-overview.dto.js';

/** What the shopping assistant does, and what it learned. Its settings are with those of the agent. */
@ApiTags('agent')
@RequirePermission('agent:manage')
@Controller({ path: 'admin/agent/assistant', version: '1' })
export class AdminAssistantController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('overview')
  @RequirePermission('agent:read')
  @ApiOperation({ summary: 'Cost, speed, who answered and how often a customer asked for a person' })
  @ApiOkResponse({ standardSchema: assistantOverviewResponseSchema })
  getOverview(
    @Query({ schema: overviewQuerySchema }) { days }: { readonly days: number },
  ): Promise<IAssistantOverview> {
    return this.queryBus.execute(new GetAssistantOverviewQuery(days));
  }

  @Get('reflexes')
  @RequirePermission('agent:read')
  @ApiOperation({ summary: 'The answers the assistant of the customers learned, kept by the agent' })
  @ApiOkResponse({ standardSchema: reflexListResponseSchema })
  listReflexes(): Promise<readonly IReflex[]> {
    return this.queryBus.execute(new ListReflexesQuery());
  }

  @Put('reflexes/:reflexId')
  @ApiOperation({ summary: 'Switch one off; one that is switched on again is tried in the shadow first' })
  @ApiOkResponse({ standardSchema: reflexResponseSchema })
  switchReflex(
    @Param('reflexId', { schema: reflexIdSchema }) reflexId: string,
    @Body({ schema: switchReflexSchema }) { isOn }: { readonly isOn: boolean },
    @CurrentActor() { userId }: IActor,
  ): Promise<IReflex> {
    return this.commandBus.execute(new SwitchReflexCommand(reflexId, isOn, userId));
  }
}
