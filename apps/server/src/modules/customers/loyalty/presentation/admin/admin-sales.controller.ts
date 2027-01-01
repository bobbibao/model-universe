import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import type { Env } from '#platform/config/env.schema.js';
import { idSchema } from '#platform/http/request.schema.js';
import { CancelSaleCampaignCommand } from '../../application/sales/commands/cancel-sale-campaign/cancel-sale-campaign.command.js';
import { SaveWeeklySaleRuleCommand } from '../../application/sales/commands/save-weekly-sale-rule/save-weekly-sale-rule.command.js';
import { StartSaleCampaignCommand } from '../../application/sales/commands/start-sale-campaign/start-sale-campaign.command.js';
import {
  GetSaleCampaignsQuery,
  type ISaleCampaignsView,
} from '../../application/sales/queries/get-sale-campaigns/get-sale-campaigns.query.js';
import {
  type ISaleCandidate,
  ListSaleCandidatesQuery,
} from '../../application/sales/queries/list-sale-candidates/list-sale-candidates.query.js';
import type { ISaleCampaign, IWeeklySaleRule } from '../../domain/sale-campaign.policy.js';
import {
  saleCampaignResponseSchema,
  saleCampaignsResponseSchema,
  saleCandidatesResponseSchema,
  type StartSaleCampaignDto,
  startSaleCampaignSchema,
  type WeeklySaleRuleDto,
  weeklySaleRuleSchema,
} from '../dto/sale-campaign.dto.js';

@ApiTags('loyalty')
@RequirePermission('loyalty:manage')
@Controller({ path: 'admin/sales', version: '1' })
export class AdminSalesController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The latest sales and the rule of the weekly ones' })
  @ApiOkResponse({ standardSchema: saleCampaignsResponseSchema })
  async list(): Promise<ISaleCampaignsView & { readonly shopUrl: string }> {
    const sales = await this.queryBus.execute(new GetSaleCampaignsQuery());
    return { ...sales, shopUrl: this.config.get('SHOP_PUBLIC_URL', { infer: true }) };
  }

  @Get('candidates')
  @ApiOperation({ summary: 'What can be put on sale, and how much it can take' })
  @ApiOkResponse({ standardSchema: saleCandidatesResponseSchema })
  listCandidates(): Promise<ISaleCandidate[]> {
    return this.queryBus.execute(new ListSaleCandidatesQuery());
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Put goods on sale for some time' })
  @ApiOkResponse({ standardSchema: saleCampaignResponseSchema })
  start(
    @Body({ schema: startSaleCampaignSchema }) { requestKey, startsAt, endsAt, ...plan }: StartSaleCampaignDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<ISaleCampaign> {
    const period = { startsAt: new Date(startsAt), endsAt: new Date(endsAt) };
    return this.commandBus.execute(new StartSaleCampaignCommand(userId, requestKey, { ...plan, ...period }));
  }

  @Put('weekly-rule')
  @ApiOperation({ summary: 'Turn the weekly sale of slow sellers on or off' })
  @ApiOkResponse({ standardSchema: weeklySaleRuleSchema })
  saveWeeklyRule(
    @Body({ schema: weeklySaleRuleSchema }) rule: WeeklySaleRuleDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IWeeklySaleRule> {
    return this.commandBus.execute(new SaveWeeklySaleRuleCommand(userId, rule));
  }

  @Post(':campaignId/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'End a sale now' })
  @ApiOkResponse({ standardSchema: saleCampaignResponseSchema })
  cancel(
    @Param('campaignId', { schema: idSchema }) id: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<ISaleCampaign> {
    return this.commandBus.execute(new CancelSaleCampaignCommand(id, userId));
  }
}
