import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { AddEvidenceCommand } from '../../application/commands/add-evidence/add-evidence.command.js';
import { AnswerOfferCommand } from '../../application/commands/answer-offer/answer-offer.command.js';
import { RequestReturnCommand } from '../../application/commands/request-return/request-return.command.js';
import { GetOwnReturnQuery } from '../../application/queries/get-own-return/get-own-return.query.js';
import { GetReturnOptionsQuery } from '../../application/queries/get-return-options/get-return-options.query.js';
import type { IReturnDetailView, IReturnOptionsView } from '../../application/queries/return.view.js';
import {
  type AddEvidenceDto,
  addEvidenceSchema,
  type AnswerOfferDto,
  answerOfferSchema,
  type RequestReturnDto,
  requestReturnSchema,
  returnDetailResponseSchema,
  returnOptionsResponseSchema,
} from '../dto/return.dto.js';

/** The customer's own returns; someone else's is a 404. */
@ApiTags('returns')
@SignedIn()
@Controller({ path: 'returns', version: '1' })
export class ReturnController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('orders/:orderId')
  @ApiOperation({ summary: 'What of an order can be returned, and its returns so far' })
  @ApiOkResponse({ standardSchema: returnOptionsResponseSchema })
  options(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IReturnOptionsView> {
    return this.queryBus.execute(new GetReturnOptionsQuery(orderId, userId));
  }

  @Post()
  @ApiOperation({ summary: 'Ask to give goods back, with a video of opening the parcel' })
  @ApiCreatedResponse({ standardSchema: returnDetailResponseSchema })
  async request(
    @Body({ schema: requestReturnSchema }) wish: RequestReturnDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IReturnDetailView> {
    const id = await this.commandBus.execute(new RequestReturnCommand(userId, wish));
    return this.queryBus.execute(new GetOwnReturnQuery(id, userId));
  }

  @Get(':returnId')
  @ApiOperation({ summary: 'One return, with its files and the offers of the shop' })
  @ApiOkResponse({ standardSchema: returnDetailResponseSchema })
  get(
    @Param('returnId', { schema: idSchema }) id: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IReturnDetailView> {
    return this.queryBus.execute(new GetOwnReturnQuery(id, userId));
  }

  @Post(':returnId/evidence')
  @HttpCode(200)
  @ApiOperation({ summary: 'Send the photos or videos the shop still wants to see' })
  @ApiOkResponse({ standardSchema: returnDetailResponseSchema })
  async addEvidence(
    @Param('returnId', { schema: idSchema }) id: number,
    @Body({ schema: addEvidenceSchema }) { evidenceIds, note }: AddEvidenceDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IReturnDetailView> {
    await this.commandBus.execute(new AddEvidenceCommand(id, userId, evidenceIds, note));
    return this.queryBus.execute(new GetOwnReturnQuery(id, userId));
  }

  @Post(':returnId/decision')
  @HttpCode(200)
  @ApiOperation({ summary: 'Accept the offer of the shop, or ask for another one' })
  @ApiOkResponse({ standardSchema: returnDetailResponseSchema })
  async answer(
    @Param('returnId', { schema: idSchema }) id: number,
    @Body({ schema: answerOfferSchema }) answer: AnswerOfferDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IReturnDetailView> {
    await this.commandBus.execute(new AnswerOfferCommand(id, userId, answer));
    return this.queryBus.execute(new GetOwnReturnQuery(id, userId));
  }
}
