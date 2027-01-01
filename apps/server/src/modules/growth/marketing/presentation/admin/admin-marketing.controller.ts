import { Controller, Get, HttpCode, Param, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InvalidRequestError } from '#common/domain/errors.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { AddAssetCommand } from '../../application/posts/commands/add-asset/add-asset.command.js';
import {
  EndCampaignCommand,
  type IEndedCampaign,
} from '../../application/campaigns/commands/end-campaign/end-campaign.command.js';
import { type IStoppedAds, PauseAdsCommand } from '../../application/ads/commands/pause-ads/pause-ads.command.js';
import type { ICampaignPage } from '../../application/campaigns/marketing-overview.interface.js';
import type { IMarketingAsset } from '../../application/marketing-records.interface.js';
import {
  GetOptionsQuery,
  type IMarketingChoices,
} from '../../application/posts/queries/get-options/get-options.query.js';
import {
  GetScorecardQuery,
  type IGrowthScorecard,
} from '../../application/campaigns/queries/get-scorecard/get-scorecard.query.js';
import { ListAgentCampaignsQuery } from '../../application/campaigns/queries/list-agent-campaigns/list-agent-campaigns.query.js';
import {
  assetResponseSchema,
  campaignPageResponseSchema,
  endedCampaignResponseSchema,
  type ListCampaignsDto,
  listCampaignsSchema,
  optionsResponseSchema,
  refSchema,
  scorecardResponseSchema,
  stoppedAdsResponseSchema,
} from '../dto/marketing.dto.js';

const MAX_FILE_BYTES = 50 * 1024 * 1024;

@ApiTags('marketing')
@RequirePermission('marketing:manage')
@Controller({ path: 'admin/marketing', version: '1' })
export class AdminMarketingController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('options')
  @ApiOperation({ summary: 'What a draft can be made of, and which channels are connected' })
  @ApiOkResponse({ standardSchema: optionsResponseSchema })
  options(): Promise<IMarketingChoices> {
    return this.queryBus.execute(new GetOptionsQuery());
  }

  @Post('assets')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } },
  })
  @ApiOperation({ summary: 'Upload a picture or an MP4 video for posts and ads: one file, at most 50 MB' })
  @ApiCreatedResponse({ standardSchema: assetResponseSchema })
  addAsset(
    @UploadedFile() file: { readonly buffer: Buffer; readonly originalname: string } | undefined,
    @CurrentActor() { userId }: IActor,
  ): Promise<IMarketingAsset> {
    if (!file) throw new InvalidRequestError('Choose a picture or a video.');
    return this.commandBus.execute(new AddAssetCommand(file.buffer, file.originalname, userId));
  }

  @Get('scorecard')
  @ApiOperation({ summary: 'This month against its target, and what the campaigns of the agent brought and cost' })
  @ApiOkResponse({ standardSchema: scorecardResponseSchema })
  scorecard(): Promise<IGrowthScorecard> {
    return this.queryBus.execute(new GetScorecardQuery());
  }

  @Get('campaigns')
  @ApiOperation({ summary: 'The campaigns of the agent, the latest first, with their ads, posts and promotions' })
  @ApiOkResponse({ standardSchema: campaignPageResponseSchema })
  campaigns(@Query({ schema: listCampaignsSchema }) page: ListCampaignsDto): Promise<ICampaignPage> {
    return this.queryBus.execute(new ListAgentCampaignsQuery(page));
  }

  @Post('campaigns/:ref/end')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'End a campaign for good: its codes, discounts and ads' })
  @ApiOkResponse({ standardSchema: endedCampaignResponseSchema })
  endCampaign(
    @Param('ref', { schema: refSchema }) ref: string,
    @CurrentActor() { userId }: IActor,
  ): Promise<IEndedCampaign> {
    return this.commandBus.execute(new EndCampaignCommand(ref, userId));
  }

  @Post('ads/pause')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Pause every ad of the agent' })
  @ApiOkResponse({ standardSchema: stoppedAdsResponseSchema })
  pauseAgentAds(@CurrentActor() { userId }: IActor): Promise<IStoppedAds> {
    return this.commandBus.execute(new PauseAdsCommand(null, userId));
  }

  @Post('ads/:ref/pause')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Pause one ad' })
  @ApiOkResponse({ standardSchema: stoppedAdsResponseSchema })
  pauseAd(@Param('ref', { schema: refSchema }) ref: string, @CurrentActor() { userId }: IActor): Promise<IStoppedAds> {
    return this.commandBus.execute(new PauseAdsCommand(ref, userId));
  }
}
