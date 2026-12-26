import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { AddGiftCommand } from '../../application/rewards/commands/add-gift/add-gift.command.js';
import { AdjustPointsCommand } from '../../application/points/commands/adjust-points/adjust-points.command.js';
import {
  CatchUpPointsCommand,
  type ICaughtUpPoints,
} from '../../application/points/commands/catch-up-points/catch-up-points.command.js';
import { FulfillGiftCommand } from '../../application/rewards/commands/fulfill-gift/fulfill-gift.command.js';
import type { IGift } from '../../application/rewards/ports/reward.repository.interface.js';
import {
  GetLoyaltyQueueQuery,
  type ILoyaltyQueueView,
} from '../../application/rewards/queries/get-loyalty-queue/get-loyalty-queue.query.js';
import type { ILedgerEntry } from '../../domain/points/ledger-entry.js';
import type { IRedemption } from '../../domain/rewards/redemption.entity.js';
import {
  type AddGiftDto,
  addGiftSchema,
  type AdjustPointsDto,
  adjustPointsSchema,
  type CatchUpPointsDto,
  catchUpPointsSchema,
  caughtUpPointsResponseSchema,
  type FulfillGiftDto,
  fulfillGiftSchema,
  ledgerEntryResponseSchema,
  loyaltyQueueResponseSchema,
} from '../dto/points/admin-loyalty.dto.js';
import { giftResponseSchema, staffRewardResponseSchema } from '../dto/rewards/reward.dto.js';
import { reconciliationsResponseSchema } from '../dto/reconciliation/reconciliation.dto.js';
import { ListReconciliationsQuery } from '../../application/reconciliation/queries/list-reconciliations/list-reconciliations.query.js';
import type { IReconciliation } from '../../application/reconciliation/ports/reconciliation.repository.interface.js';

@ApiTags('loyalty')
@RequirePermission('loyalty:manage')
@Controller({ path: 'admin/loyalty', version: '1' })
export class AdminLoyaltyController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Gifts to send, and orders whose points are still held' })
  @ApiOkResponse({ standardSchema: loyaltyQueueResponseSchema })
  queue(): Promise<ILoyaltyQueueView> {
    return this.queryBus.execute(new GetLoyaltyQueueQuery());
  }

  @Get('reconciliations')
  @ApiOperation({ summary: 'The daily check of the promotions, the last 60 days' })
  @ApiOkResponse({ standardSchema: reconciliationsResponseSchema })
  listReconciliations(): Promise<IReconciliation[]> {
    return this.queryBus.execute(new ListReconciliationsQuery());
  }

  @Post('gifts')
  @ApiOperation({ summary: 'Offer a product of the shop for points' })
  @ApiCreatedResponse({ standardSchema: giftResponseSchema })
  addGift(@Body({ schema: addGiftSchema }) gift: AddGiftDto, @CurrentActor() { userId }: IActor): Promise<IGift> {
    return this.commandBus.execute(new AddGiftCommand(userId, gift));
  }

  @Post('gifts/:redemptionId/fulfill')
  @HttpCode(200)
  @ApiOperation({ summary: 'Record that a gift was handed over or sent' })
  @ApiOkResponse({ standardSchema: staffRewardResponseSchema })
  fulfillGift(
    @Param('redemptionId', { schema: idSchema }) id: number,
    @Body({ schema: fulfillGiftSchema }) { fulfillmentReference }: FulfillGiftDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IRedemption> {
    return this.commandBus.execute(new FulfillGiftCommand(id, userId, fulfillmentReference));
  }

  @Post('adjustments')
  @HttpCode(200)
  @ApiOperation({ summary: 'Correct the points a member can spend' })
  @ApiOkResponse({ standardSchema: ledgerEntryResponseSchema })
  adjust(
    @Body({ schema: adjustPointsSchema }) adjustment: AdjustPointsDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<ILedgerEntry> {
    return this.commandBus.execute(new AdjustPointsCommand(userId, adjustment));
  }

  @Post('catch-up')
  @HttpCode(200)
  @ApiOperation({ summary: 'Give points for purchases completed before the loyalty policy was approved' })
  @ApiOkResponse({ standardSchema: caughtUpPointsResponseSchema })
  catchUp(
    @Body({ schema: catchUpPointsSchema }) { reason }: CatchUpPointsDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<ICaughtUpPoints> {
    return this.commandBus.execute(new CatchUpPointsCommand(userId, reason));
  }
}
