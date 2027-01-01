import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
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
import { SaveFreeShippingCommand } from '../../application/rewards/commands/save-free-shipping/save-free-shipping.command.js';
import { ListFreeShippingRewardsQuery } from '../../application/rewards/queries/list-free-shipping-rewards/list-free-shipping-rewards.query.js';
import type { IGift } from '../../application/rewards/reward.repository.interface.js';
import {
  GetLoyaltyQueueQuery,
  type ILoyaltyQueueView,
} from '../../application/rewards/queries/get-loyalty-queue/get-loyalty-queue.query.js';
import type { ILedgerEntry } from '../../domain/points/ledger-entry.js';
import type { IRedemption } from '../../domain/rewards/redemption.entity.js';
import type { IFreeShippingReward } from '../../domain/rewards/reward.policy.js';
import {
  type AddGiftDto,
  addGiftSchema,
  type AdjustPointsDto,
  adjustPointsSchema,
  type CatchUpPointsDto,
  catchUpPointsSchema,
  caughtUpPointsResponseSchema,
  freeShippingRewardsResponseSchema,
  type FulfillGiftDto,
  fulfillGiftSchema,
  ledgerEntryResponseSchema,
  loyaltyQueueResponseSchema,
  type SaveFreeShippingDto,
  saveFreeShippingSchema,
} from '../dto/admin-loyalty.dto.js';
import { giftResponseSchema, staffRewardResponseSchema } from '../dto/reward.dto.js';
import { reconciliationsResponseSchema } from '../dto/coupons/reconciliation.dto.js';
import { ListReconciliationsQuery } from '../../application/coupons/queries/list-reconciliations/list-reconciliations.query.js';
import type { IReconciliation } from '../../application/coupons/reconciliation.repository.interface.js';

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

  @Get('free-shipping')
  @ApiOperation({ summary: 'Free shipping members get for points, what is switched off included' })
  @ApiOkResponse({ standardSchema: freeShippingRewardsResponseSchema })
  listFreeShipping(): Promise<IFreeShippingReward[]> {
    return this.queryBus.execute(new ListFreeShippingRewardsQuery());
  }

  @Put('free-shipping')
  @ApiOperation({ summary: 'Offer exactly these amounts of free shipping for points' })
  @ApiOkResponse({ standardSchema: freeShippingRewardsResponseSchema })
  saveFreeShipping(
    @Body({ schema: saveFreeShippingSchema }) { rewards }: SaveFreeShippingDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IFreeShippingReward[]> {
    return this.commandBus.execute(new SaveFreeShippingCommand(userId, rewards));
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
