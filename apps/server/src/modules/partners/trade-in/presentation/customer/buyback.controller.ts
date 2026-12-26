import { Body, Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { omit } from '#common/domain/omit.js';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { SubmitBuybackCommand } from '../../application/buybacks/commands/submit-buyback/submit-buyback.command.js';
import {
  type BuybackStep,
  TakeBuybackStepCommand,
} from '../../application/buybacks/commands/take-buyback-step/take-buyback-step.command.js';
import type { IBuybackSummary, IBuybackView } from '../../application/buybacks/queries/buyback.view.js';
import {
  EstimateUnitQuery,
  type IUnitEstimate,
} from '../../application/valuation/queries/estimate-unit/estimate-unit.query.js';
import { GetBuybackQuery } from '../../application/buybacks/queries/get-buyback/get-buyback.query.js';
import { ListBuybacksQuery } from '../../application/buybacks/queries/list-buybacks/list-buybacks.query.js';
import {
  buybackListResponseSchema,
  buybackResponseSchema,
  type OwnBuybackActionDto,
  ownBuybackActionSchema,
  type SubmitBuybackDto,
  submitBuybackSchema,
} from '../dto/buyback.dto.js';
import { type EstimateUnitDto, estimateUnitSchema, unitEstimateResponseSchema } from '../dto/trade-in.dto.js';

const toStep = (dto: OwnBuybackActionDto): BuybackStep => {
  switch (dto.action) {
    case 'add_evidence':
      return { action: dto.action, evidenceIds: dto.evidenceIds, note: dto.details };
    case 'send_item':
      return { action: dto.action, inboundReference: dto.inboundReference };
    case 'request_review':
    case 'reject':
    case 'cancel':
      return { action: dto.action, reason: dto.details };
    case 'accept':
    case 'accept_return':
      return { action: dto.action };
  }
};

/** Units the customer offers to the shop; someone else's request is a 404. */
@ApiTags('trade-in')
@SignedIn()
@Controller({ path: 'buyback', version: '1' })
export class BuybackController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The own requests, the newest first' })
  @ApiOkResponse({ standardSchema: buybackListResponseSchema })
  list(@CurrentActor() { userId }: IActor): Promise<IBuybackSummary[]> {
    return this.queryBus.execute(new ListBuybacksQuery(userId));
  }

  @Get(':requestId')
  @ApiOperation({ summary: 'One own request with its offers and history' })
  @ApiOkResponse({ standardSchema: buybackResponseSchema })
  get(
    @Param('requestId', { schema: idSchema }) requestId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IBuybackView> {
    return this.queryBus.execute(new GetBuybackQuery(requestId, userId));
  }

  @Post('estimate')
  @HttpCode(200)
  @ApiOperation({ summary: 'What the shop would pay for a unit, before anything is sent' })
  @ApiOkResponse({ standardSchema: unitEstimateResponseSchema })
  estimate(@Body({ schema: estimateUnitSchema }) request: EstimateUnitDto): Promise<IUnitEstimate> {
    const { declaredIssues, seriousDamage: hasSeriousDamage, ...unit } = request;
    return this.queryBus.execute(new EstimateUnitQuery(unit, declaredIssues, hasSeriousDamage));
  }

  @Post()
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Offer a unit to the shop, for money or in a trade' })
  @ApiCreatedResponse({ standardSchema: buybackResponseSchema })
  async submit(
    @Body({ schema: submitBuybackSchema }) request: SubmitBuybackDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() actor: IActor,
  ): Promise<IBuybackView> {
    const { seriousDamage: hasSeriousDamage, ...unit } = omit(request, 'confirmations');
    const command = new SubmitBuybackCommand(actor.userId, requestKey, { ...unit, hasSeriousDamage });
    return this.get(await this.commandBus.execute(command), actor);
  }

  @Post(':requestId/actions')
  @HttpCode(200)
  @ApiOperation({ summary: 'Send more photos, send the unit, or decide about an offer' })
  @ApiOkResponse({ standardSchema: buybackResponseSchema })
  async act(
    @Param('requestId', { schema: idSchema }) requestId: number,
    @Body({ schema: ownBuybackActionSchema }) action: OwnBuybackActionDto,
    @CurrentActor() actor: IActor,
  ): Promise<IBuybackView> {
    const { userId } = actor;
    const change = { requestId, expectedVersion: action.expectedVersion, actorUserId: userId, ownerUserId: userId };
    await this.commandBus.execute(new TakeBuybackStepCommand(change, toStep(action)));
    return this.get(requestId, actor);
  }
}
