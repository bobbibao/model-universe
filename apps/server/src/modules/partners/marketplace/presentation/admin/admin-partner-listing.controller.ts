import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { ModerateListingCommand } from '../../application/listings/commands/moderate-listing/moderate-listing.command.js';
import { RecordGuaranteeTransferCommand } from '../../application/guarantees/commands/record-guarantee-transfer/record-guarantee-transfer.command.js';
import { GetGuaranteesQuery } from '../../application/guarantees/queries/get-guarantees/get-guarantees.query.js';
import { GetListingQuery } from '../../application/listings/queries/get-listing/get-listing.query.js';
import {
  type IListingList,
  ListListingsQuery,
} from '../../application/listings/queries/list-listings/list-listings.query.js';
import type { IListingGuaranteesView } from '../../application/guarantees/queries/guarantee.view.js';
import type { IListingView } from '../../application/listings/queries/listing.view.js';
import {
  guaranteesResponseSchema,
  type RecordGuaranteeTransferDto,
  recordGuaranteeTransferSchema,
} from '../dto/guarantee.dto.js';
import {
  listingForAdminResponseSchema,
  listingQueueResponseSchema,
  type ModerateListingDto,
  moderateListingSchema,
} from '../dto/listing.dto.js';
import { offsetSchema } from '../dto/partner.dto.js';

@ApiTags('marketplace')
@RequirePermission('marketplace:manage')
@Controller({ path: 'admin/partner-listings', version: '1' })
export class AdminPartnerListingController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Listings of all sellers, those that wait for a review first' })
  @ApiOkResponse({ standardSchema: listingQueueResponseSchema })
  list(@Query('offset', { schema: offsetSchema }) offset: number): Promise<IListingList> {
    return this.queryBus.execute(new ListListingsQuery(offset));
  }

  @Get(':listingId')
  @ApiOperation({ summary: 'One listing with its photos, its history and who offers it' })
  @ApiOkResponse({ standardSchema: listingForAdminResponseSchema })
  get(@Param('listingId', { schema: idSchema }) listingId: number): Promise<IListingView> {
    return this.queryBus.execute(new GetListingQuery(listingId));
  }

  @Post(':listingId/actions')
  @HttpCode(200)
  @ApiOperation({ summary: 'Approve or reject what a seller wrote, put a listing on sale or take it down' })
  @ApiOkResponse({ standardSchema: listingForAdminResponseSchema })
  async moderate(
    @Param('listingId', { schema: idSchema }) listingId: number,
    @Body({ schema: moderateListingSchema }) { action, reason, expectedVersion }: ModerateListingDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IListingView> {
    const moderation = { action, reason, expectedVersion };
    await this.commandBus.execute(new ModerateListingCommand(listingId, userId, moderation));
    return this.get(listingId);
  }

  @Get(':listingId/guarantee')
  @ApiOperation({ summary: 'The guarantees of a listing and the money the shop holds' })
  @ApiOkResponse({ standardSchema: guaranteesResponseSchema })
  guarantee(@Param('listingId', { schema: idSchema }) listingId: number): Promise<IListingGuaranteesView> {
    return this.queryBus.execute(new GetGuaranteesQuery(listingId));
  }

  @Post(':listingId/guarantee')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Record a bank transfer staff verified: the guarantee arrived or went back' })
  @ApiOkResponse({ standardSchema: guaranteesResponseSchema })
  async recordTransfer(
    @Param('listingId', { schema: idSchema }) listingId: number,
    @Body({ schema: recordGuaranteeTransferSchema }) body: RecordGuaranteeTransferDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IListingGuaranteesView> {
    const { guaranteeId, kind, amountVnd, externalReference, reason } = body;
    const checks = { isBankVerified: body.bankVerified, areObligationsSettled: body.obligationsSettled };
    const transfer = { kind, amountVnd, externalReference, reason, actorUserId: userId };
    await this.commandBus.execute(new RecordGuaranteeTransferCommand(listingId, guaranteeId, transfer, checks));
    return this.guarantee(listingId);
  }
}
