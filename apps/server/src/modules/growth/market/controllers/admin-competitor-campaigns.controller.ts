import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type AddCampaignDto,
  addCampaignSchema,
  type CampaignDto,
  campaignPageResponseSchema,
  campaignResponseSchema,
  type ListCampaignsDto,
  listCampaignsSchema,
} from '../dto/competitor-campaign.dto.js';
import { CompetitorCampaignsService } from '../services/competitor-campaigns.service.js';
import { type RemovedDto, removedResponseSchema } from '../dto/competitor.dto.js';

@ApiTags('market')
@RequirePermission('market:manage')
@Controller({ path: 'admin/market/campaigns', version: '1' })
export class AdminCompetitorCampaignsController {
  constructor(private readonly campaigns: CompetitorCampaignsService) {}

  @Get()
  @RequirePermission('market:read')
  @ApiOperation({ summary: 'The sales and promotions of competitors, the latest seen first' })
  @ApiOkResponse({ standardSchema: campaignPageResponseSchema })
  list(@Query({ schema: listCampaignsSchema }) page: ListCampaignsDto): Promise<IPage<CampaignDto>> {
    return this.campaigns.list(page);
  }

  @Post()
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Add a campaign somebody saw' })
  @ApiCreatedResponse({ standardSchema: campaignResponseSchema })
  add(@Body({ schema: addCampaignSchema }) campaign: AddCampaignDto): Promise<CampaignDto> {
    return this.campaigns.add(campaign);
  }

  @Post(':campaignId/remove')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Delete a campaign' })
  @ApiOkResponse({ standardSchema: removedResponseSchema })
  async remove(@Param('campaignId', { schema: idSchema }) id: number): Promise<RemovedDto> {
    await this.campaigns.remove(id);
    return { removed: true };
  }
}
