import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { AddOrderGiftCommand } from '../../application/commands/add-order-gift/add-order-gift.command.js';
import { ChangeGiftStockCommand } from '../../application/commands/change-gift-stock/change-gift-stock.command.js';
import { ChangeOrderGiftCommand } from '../../application/commands/change-order-gift/change-order-gift.command.js';
import { RemoveOrderGiftCommand } from '../../application/commands/remove-order-gift/remove-order-gift.command.js';
import {
  type IGiftView,
  ListOrderGiftsQuery,
} from '../../application/queries/list-order-gifts/list-order-gifts.query.js';
import type { IGift } from '../../domain/gift.policy.js';
import {
  giftResponseSchema,
  type GiftStockDto,
  giftStockSchema,
  giftsResponseSchema,
  type GiftTermsDto,
  giftTermsSchema,
  type NewGiftDto,
  newGiftSchema,
} from '../dto/gift.dto.js';

@ApiTags('gifts')
@RequirePermission('gifts:manage')
@Controller({ path: 'admin/gifts', version: '1' })
export class AdminGiftsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The gifts that come with orders, those that are off included' })
  @ApiOkResponse({ standardSchema: giftsResponseSchema })
  list(): Promise<IGiftView[]> {
    return this.queryBus.execute(new ListOrderGiftsQuery());
  }

  @Post()
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Add a gift' })
  @ApiCreatedResponse({ standardSchema: giftResponseSchema })
  add(
    @Body({ schema: newGiftSchema }) { stock, ...terms }: NewGiftDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IGift> {
    return this.commandBus.execute(new AddOrderGiftCommand(userId, terms, stock));
  }

  @Put(':giftId')
  @ApiOperation({ summary: 'Replace the terms of a gift; its stock changes on its own' })
  @ApiOkResponse({ standardSchema: giftResponseSchema })
  change(
    @Param('giftId', { schema: idSchema }) id: number,
    @Body({ schema: giftTermsSchema }) terms: GiftTermsDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IGift> {
    return this.commandBus.execute(new ChangeOrderGiftCommand(id, userId, terms));
  }

  @Post(':giftId/stock')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Add pieces that came in, or with a minus take off lost ones' })
  @ApiOkResponse({ standardSchema: giftResponseSchema })
  changeStock(
    @Param('giftId', { schema: idSchema }) id: number,
    @Body({ schema: giftStockSchema }) { change }: GiftStockDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IGift> {
    return this.commandBus.execute(new ChangeGiftStockCommand(id, userId, change));
  }

  @Delete(':giftId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a gift; orders that have it keep it' })
  @ApiNoContentResponse()
  remove(@Param('giftId', { schema: idSchema }) id: number, @CurrentActor() { userId }: IActor): Promise<void> {
    return this.commandBus.execute(new RemoveOrderGiftCommand(id, userId));
  }
}
