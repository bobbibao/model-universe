import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { type Command, CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { permissionRefusal } from '#platform/auth/permissions.js';
import { idSchema } from '#platform/http/request.schema.js';
import { AskForEvidenceCommand } from '../../application/commands/ask-for-evidence/ask-for-evidence.command.js';
import { ConfirmComplaintCommand } from '../../application/commands/confirm-complaint/confirm-complaint.command.js';
import { FulfillOfferCommand } from '../../application/commands/fulfill-offer/fulfill-offer.command.js';
import { OfferSupportCommand } from '../../application/commands/offer-support/offer-support.command.js';
import { OpenComplaintCommand } from '../../application/commands/open-complaint/open-complaint.command.js';
import { RestockLineCommand } from '../../application/commands/restock-line/restock-line.command.js';
import { ReviewReturnCommand } from '../../application/commands/review-return/review-return.command.js';
import { GetReturnQuery } from '../../application/queries/get-return/get-return.query.js';
import { ListReturnsQuery } from '../../application/queries/list-returns/list-returns.query.js';
import {
  type IAdminReturnRowView,
  type IAdminReturnView,
  withoutMoneyWork,
} from '../../application/queries/return.view.js';
import {
  adminReturnResponseSchema,
  type AskForEvidenceDto,
  askForEvidenceSchema,
  type FulfillOfferDto,
  fulfillOfferSchema,
  type ListReturnsDto,
  listReturnsSchema,
  type OfferSupportDto,
  offerSupportSchema,
  type OpenComplaintDto,
  openComplaintSchema,
  returnPageResponseSchema,
  type ReviewReturnDto,
  reviewReturnSchema,
} from '../dto/return.dto.js';

/** Staff follow returns; only an admin changes them. Every change answers with the return as it is now. */
@ApiTags('returns')
@Controller({ path: 'admin/returns', version: '1' })
export class AdminReturnController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @RequirePermission('returns:read')
  @ApiOperation({ summary: 'Returns, those that wait for the shop first' })
  @ApiOkResponse({ standardSchema: returnPageResponseSchema })
  list(@Query({ schema: listReturnsSchema }) search: ListReturnsDto): Promise<IPage<IAdminReturnRowView>> {
    return this.queryBus.execute(new ListReturnsQuery(search));
  }

  @Post()
  @RequirePermission('returns:manage')
  @ApiOperation({ summary: 'Write down a complaint the customer told the shop elsewhere; it is confirmed at once' })
  @ApiCreatedResponse({ standardSchema: adminReturnResponseSchema })
  async open(
    @Body({ schema: openComplaintSchema }) complaint: OpenComplaintDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IAdminReturnView> {
    const id = await this.commandBus.execute(new OpenComplaintCommand(userId, complaint));
    return this.queryBus.execute(new GetReturnQuery(id));
  }

  @Get(':returnId')
  @RequirePermission('returns:read')
  @ApiOperation({ summary: 'One return, with its files, its offers and, for an admin, how much may go back' })
  @ApiOkResponse({ standardSchema: adminReturnResponseSchema })
  async get(
    @Param('returnId', { schema: idSchema }) id: number,
    @CurrentActor() actor: IActor,
  ): Promise<IAdminReturnView> {
    const view = await this.queryBus.execute(new GetReturnQuery(id));
    return permissionRefusal(actor, 'returns:manage') ? withoutMoneyWork(view) : view;
  }

  @Post(':returnId/confirmation')
  @HttpCode(200)
  @RequirePermission('returns:manage')
  @ApiOperation({ summary: 'Agree that something is wrong; the customer gets the code of the complaint' })
  @ApiOkResponse({ standardSchema: adminReturnResponseSchema })
  confirm(
    @Param('returnId', { schema: idSchema }) id: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IAdminReturnView> {
    return this.run(id, new ConfirmComplaintCommand(id, userId));
  }

  @Post(':returnId/evidence-request')
  @HttpCode(200)
  @RequirePermission('returns:manage')
  @ApiOperation({ summary: 'Ask the customer for more evidence, with a day to send it' })
  @ApiOkResponse({ standardSchema: adminReturnResponseSchema })
  askForEvidence(
    @Param('returnId', { schema: idSchema }) id: number,
    @Body({ schema: askForEvidenceSchema }) { note }: AskForEvidenceDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IAdminReturnView> {
    return this.run(id, new AskForEvidenceCommand(id, userId, note));
  }

  @Put(':returnId/intake')
  @RequirePermission('returns:manage')
  @ApiOperation({ summary: 'Say what arrived and in which condition, or reject the return' })
  @ApiOkResponse({ standardSchema: adminReturnResponseSchema })
  review(
    @Param('returnId', { schema: idSchema }) id: number,
    @Body({ schema: reviewReturnSchema }) review: ReviewReturnDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IAdminReturnView> {
    return this.run(id, new ReviewReturnCommand(id, userId, review));
  }

  @Put(':returnId/items/:lineId/restock')
  @RequirePermission('returns:manage')
  @ApiOperation({ summary: 'Put received goods back on the shelf, once' })
  @ApiOkResponse({ standardSchema: adminReturnResponseSchema })
  restock(
    @Param('returnId', { schema: idSchema }) id: number,
    @Param('lineId', { schema: idSchema }) lineId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IAdminReturnView> {
    return this.run(id, new RestockLineCommand(id, userId, lineId));
  }

  @Post(':returnId/resolution')
  @HttpCode(200)
  @RequirePermission('returns:manage')
  @ApiOperation({ summary: 'Offer the customer goods, a repair or money' })
  @ApiOkResponse({ standardSchema: adminReturnResponseSchema })
  offer(
    @Param('returnId', { schema: idSchema }) id: number,
    @Body({ schema: offerSupportSchema }) { expectedVersion, ...offer }: OfferSupportDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IAdminReturnView> {
    return this.run(id, new OfferSupportCommand(id, userId, expectedVersion, offer));
  }

  @Post(':returnId/resolution/fulfill')
  @HttpCode(200)
  @RequirePermission('returns:manage')
  @ApiOperation({ summary: 'Say that the shop did what the customer accepted' })
  @ApiOkResponse({ standardSchema: adminReturnResponseSchema })
  fulfill(
    @Param('returnId', { schema: idSchema }) id: number,
    @Body({ schema: fulfillOfferSchema }) fulfillment: FulfillOfferDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IAdminReturnView> {
    return this.run(id, new FulfillOfferCommand(id, userId, fulfillment));
  }

  private async run(returnId: number, command: Command<void>): Promise<IAdminReturnView> {
    await this.commandBus.execute(command);
    return this.queryBus.execute(new GetReturnQuery(returnId));
  }
}
