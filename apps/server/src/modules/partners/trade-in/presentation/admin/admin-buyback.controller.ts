import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { type Command, CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { DecideConditionCaseCommand } from '../../application/condition-cases/commands/decide-condition-case/decide-condition-case.command.js';
import { OfferFinalPriceCommand } from '../../application/buybacks/commands/offer-final-price/offer-final-price.command.js';
import { PublishUnitCommand } from '../../application/units/commands/publish-unit/publish-unit.command.js';
import { ReviewUnitCommand } from '../../application/units/commands/review-unit/review-unit.command.js';
import { SettleBuybackCommand } from '../../application/buybacks/commands/settle-buyback/settle-buyback.command.js';
import { TakeBuybackStepCommand } from '../../application/buybacks/commands/take-buyback-step/take-buyback-step.command.js';
import { TakeIntoStockCommand } from '../../application/units/commands/take-into-stock/take-into-stock.command.js';
import type { IBuybackSummary, IBuybackView } from '../../application/buybacks/queries/buyback.view.js';
import { GetBuybackQuery } from '../../application/buybacks/queries/get-buyback/get-buyback.query.js';
import { ListBuybacksQuery } from '../../application/buybacks/queries/list-buybacks/list-buybacks.query.js';
import type { IRequestChange } from '../../application/shared/services/request-change.interface.js';
import { LISTING_CHECKS } from '../../domain/units/listing-qc.js';
import {
  type BuybackActionDto,
  buybackActionSchema,
  buybackForAdminResponseSchema,
  buybackListResponseSchema,
  type PublishBuybackDto,
  publishBuybackSchema,
  type ReviewUnitDto,
  reviewUnitSchema,
  type SettleBuybackDto,
  settleBuybackSchema,
} from '../dto/buyback.dto.js';
import {
  type ReviewConditionCaseDto,
  reviewConditionCaseSchema,
  type TakeIntoStockDto,
  takeIntoStockSchema,
} from '../dto/trade-in.dto.js';
import { toCaseReview } from '../dto/case-review.mapper.js';

const toCommand = (change: IRequestChange, dto: BuybackActionDto): Command<void> => {
  switch (dto.action) {
    case 'request_evidence':
      return new TakeBuybackStepCommand(change, { action: dto.action, evidenceRequest: dto.details });
    case 'return_offer':
      return new TakeBuybackStepCommand(change, { action: dto.action, details: dto.details });
    case 'preliminary_offer': {
      const { action, amountVnd = null, details } = dto;
      return new TakeBuybackStepCommand(change, { action, amountVnd, details });
    }
    case 'received':
      return new TakeBuybackStepCommand(change, { action: dto.action, inspection: dto.details });
    case 'return_dispatched':
      return new TakeBuybackStepCommand(change, { action: dto.action, tracking: dto.inboundReference });
    case 'approve_trade_refund':
      return new TakeBuybackStepCommand(change, { action: dto.action });
    case 'final_offer': {
      const { amountVnd = null, details, inspectedIssues, inspectionEvidenceIds } = dto;
      return new OfferFinalPriceCommand(change, {
        amountVnd,
        details,
        inspectedIssues,
        inspectionEvidenceIds,
        hasSeriousDamage: dto.seriousDamage,
        isConditionConfirmed: dto.conditionMatchesApproved,
      });
    }
  }
};

@ApiTags('trade-in')
@RequirePermission('trade-in:manage')
@Controller({ path: 'admin/buyback', version: '1' })
export class AdminBuybackController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'All requests, the newest first' })
  @ApiOkResponse({ standardSchema: buybackListResponseSchema })
  list(): Promise<IBuybackSummary[]> {
    return this.queryBus.execute(new ListBuybacksQuery());
  }

  @Get(':requestId')
  @ApiOperation({ summary: 'One request with its customer, review and listing' })
  @ApiOkResponse({ standardSchema: buybackForAdminResponseSchema })
  get(@Param('requestId', { schema: idSchema }) requestId: number): Promise<IBuybackView> {
    return this.queryBus.execute(new GetBuybackQuery(requestId));
  }

  @Post(':requestId/actions')
  @HttpCode(200)
  @ApiOperation({ summary: 'Ask for photos, offer a price, receive the unit, or send it back' })
  @ApiOkResponse({ standardSchema: buybackForAdminResponseSchema })
  act(
    @Param('requestId', { schema: idSchema }) requestId: number,
    @Body({ schema: buybackActionSchema }) action: BuybackActionDto,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<IBuybackView> {
    const { expectedVersion } = action;
    return this.run(requestId, toCommand({ requestId, expectedVersion, actorUserId }, action));
  }

  @Post(':requestId/condition-case')
  @HttpCode(200)
  @ApiOperation({ summary: 'Decide which product of the shop the unit is priced as' })
  @ApiOkResponse({ standardSchema: buybackForAdminResponseSchema })
  decideCondition(
    @Param('requestId', { schema: idSchema }) requestId: number,
    @Body({ schema: reviewConditionCaseSchema }) review: ReviewConditionCaseDto,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<IBuybackView> {
    const change = { requestId, expectedVersion: review.expectedVersion, actorUserId };
    return this.run(requestId, new DecideConditionCaseCommand('buyback', change, toCaseReview(review)));
  }

  @Post(':requestId/payout')
  @HttpCode(200)
  @ApiOperation({ summary: 'Record the transfer that settled an accepted offer; safe to repeat' })
  @ApiOkResponse({ standardSchema: buybackForAdminResponseSchema })
  settle(
    @Param('requestId', { schema: idSchema }) requestId: number,
    @Body({ schema: settleBuybackSchema }) transfer: SettleBuybackDto,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<IBuybackView> {
    const { expectedVersion, amountVnd, externalReference, details: reason } = transfer;
    const change = { requestId, expectedVersion, actorUserId };
    return this.run(requestId, new SettleBuybackCommand(change, { amountVnd, externalReference, reason }));
  }

  @Post(':requestId/qc')
  @HttpCode(200)
  @ApiOperation({ summary: 'Record the checks before the unit may go into stock' })
  @ApiOkResponse({ standardSchema: buybackForAdminResponseSchema })
  review(
    @Param('requestId', { schema: idSchema }) requestId: number,
    @Body({ schema: reviewUnitSchema }) review: ReviewUnitDto,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<IBuybackView> {
    const { expectedVersion, productId, checks, details: notes } = review;
    const tickedChecks = LISTING_CHECKS.filter((check) => checks[check]);
    const change = { requestId, expectedVersion, actorUserId };
    return this.run(requestId, new ReviewUnitCommand(change, { productId, tickedChecks, notes }));
  }

  @Post(':requestId/intake')
  @HttpCode(200)
  @ApiOperation({ summary: 'Take the unit into stock, still hidden; safe to repeat' })
  @ApiOkResponse({ standardSchema: buybackForAdminResponseSchema })
  takeIn(
    @Param('requestId', { schema: idSchema }) requestId: number,
    @Body({ schema: takeIntoStockSchema }) receipt: TakeIntoStockDto,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<IBuybackView> {
    const { expectedVersion, productId, details: note } = receipt;
    const change = { requestId, expectedVersion, actorUserId };
    return this.run(requestId, new TakeIntoStockCommand('buyback', change, { productId, note }));
  }

  @Post(':requestId/publish')
  @HttpCode(200)
  @ApiOperation({ summary: 'Put the unit on sale' })
  @ApiOkResponse({ standardSchema: buybackForAdminResponseSchema })
  publish(
    @Param('requestId', { schema: idSchema }) requestId: number,
    @Body({ schema: publishBuybackSchema }) { expectedVersion }: PublishBuybackDto,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<IBuybackView> {
    return this.run(requestId, new PublishUnitCommand('buyback', { requestId, expectedVersion, actorUserId }));
  }

  private async run(requestId: number, command: Command<void>): Promise<IBuybackView> {
    await this.commandBus.execute(command);
    return this.get(requestId);
  }
}
