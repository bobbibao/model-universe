import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { ActivateDraftAdCommand } from '../../application/posts/commands/activate-draft-ad/activate-draft-ad.command.js';
import { EndDraftCommand } from '../../application/posts/commands/end-draft/end-draft.command.js';
import { PauseAdsCommand } from '../../application/ads/commands/pause-ads/pause-ads.command.js';
import { PublishDraftCommand } from '../../application/posts/commands/publish-draft/publish-draft.command.js';
import { SaveDraftCommand } from '../../application/posts/commands/save-draft/save-draft.command.js';
import type { IDraftOverview } from '../../application/campaigns/marketing-overview.interface.js';
import { GetDraftQuery } from '../../application/posts/queries/get-draft/get-draft.query.js';
import { ListDraftsQuery } from '../../application/posts/queries/list-drafts/list-drafts.query.js';
import { adRefOf } from '../../domain/posts/marketing-draft.js';
import {
  draftPageResponseSchema,
  draftResponseSchema,
  type ListDraftsDto,
  listDraftsSchema,
  type SaveDraftDto,
  saveDraftSchema,
} from '../dto/marketing-draft.dto.js';

@ApiTags('marketing')
@RequirePermission('marketing:manage')
@Controller({ path: 'admin/marketing/drafts', version: '1' })
export class AdminMarketingDraftsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Posts and ads admins wrote, the latest first, with what became of them' })
  @ApiOkResponse({ standardSchema: draftPageResponseSchema })
  list(@Query({ schema: listDraftsSchema }) page: ListDraftsDto): Promise<IPage<IDraftOverview>> {
    return this.queryBus.execute(new ListDraftsQuery(page));
  }

  @Get(':draftId')
  @ApiOperation({ summary: 'One post or ad an admin wrote' })
  @ApiOkResponse({ standardSchema: draftResponseSchema })
  get(@Param('draftId', { schema: idSchema }) draftId: number): Promise<IDraftOverview> {
    return this.queryBus.execute(new GetDraftQuery(draftId));
  }

  @Post()
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Write a post or an ad down; nothing is sent' })
  @ApiCreatedResponse({ standardSchema: draftResponseSchema })
  async create(
    @Body({ schema: saveDraftSchema }) content: SaveDraftDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IDraftOverview> {
    return this.get(await this.commandBus.execute(new SaveDraftCommand(content, userId)));
  }

  @Put(':draftId')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Change a draft that was not sent yet' })
  @ApiOkResponse({ standardSchema: draftResponseSchema })
  async change(
    @Param('draftId', { schema: idSchema }) draftId: number,
    @Body({ schema: saveDraftSchema }) content: SaveDraftDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IDraftOverview> {
    return this.get(await this.commandBus.execute(new SaveDraftCommand(content, userId, draftId)));
  }

  @Post(':draftId/publish')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({
    summary: 'Post it on the Facebook Page, or create the ad: paused, with its whole budget reserved this month',
  })
  @ApiOkResponse({ standardSchema: draftResponseSchema })
  async publish(@Param('draftId', { schema: idSchema }) draftId: number): Promise<IDraftOverview> {
    await this.commandBus.execute(new PublishDraftCommand(draftId));
    return this.get(draftId);
  }

  @Post(':draftId/activate')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Start its ad, which costs money from now on' })
  @ApiOkResponse({ standardSchema: draftResponseSchema })
  async activate(@Param('draftId', { schema: idSchema }) draftId: number): Promise<IDraftOverview> {
    await this.commandBus.execute(new ActivateDraftAdCommand(draftId));
    return this.get(draftId);
  }

  @Post(':draftId/pause')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Pause its ad' })
  @ApiOkResponse({ standardSchema: draftResponseSchema })
  async pause(
    @Param('draftId', { schema: idSchema }) draftId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IDraftOverview> {
    const { ref } = await this.get(draftId);
    await this.commandBus.execute(new PauseAdsCommand(adRefOf(ref), userId));
    return this.get(draftId);
  }

  @Post(':draftId/end')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'End it for good: an ad stops, a planned post is deleted, a post that is up stays' })
  @ApiOkResponse({ standardSchema: draftResponseSchema })
  async end(
    @Param('draftId', { schema: idSchema }) draftId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IDraftOverview> {
    await this.commandBus.execute(new EndDraftCommand(draftId, userId));
    return this.get(draftId);
  }
}
