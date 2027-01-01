import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { periodOf } from '#common/domain/period.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema, periodQueryFields } from '#platform/http/request.schema.js';
import { AddWheelPrizeCommand } from '../../application/points/commands/add-wheel-prize/add-wheel-prize.command.js';
import { ChangeWheelPrizeCommand } from '../../application/points/commands/change-wheel-prize/change-wheel-prize.command.js';
import { RemoveWheelPrizeCommand } from '../../application/points/commands/remove-wheel-prize/remove-wheel-prize.command.js';
import {
  GetWheelStatisticsQuery,
  type IWheelStatistics,
} from '../../application/points/queries/get-wheel-statistics/get-wheel-statistics.query.js';
import { ListWheelPrizesQuery } from '../../application/points/queries/list-wheel-prizes/list-wheel-prizes.query.js';
import type { IWheelPrize } from '../../domain/points/wheel.policy.js';
import {
  wheelPrizeResponseSchema,
  wheelPrizesResponseSchema,
  type WheelPrizeTermsDto,
  wheelPrizeTermsSchema,
  wheelStatisticsResponseSchema,
} from '../dto/wheel.dto.js';

const periodQuerySchema = z.object(periodQueryFields);

@ApiTags('loyalty')
@RequirePermission('loyalty:manage')
@Controller({ path: 'admin/wheel', version: '1' })
export class AdminWheelController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('prizes')
  @ApiOperation({ summary: 'The prizes of the lucky wheel, those that are off included' })
  @ApiOkResponse({ standardSchema: wheelPrizesResponseSchema })
  list(): Promise<IWheelPrize[]> {
    return this.queryBus.execute(new ListWheelPrizesQuery());
  }

  @Get('statistics')
  @ApiOperation({ summary: 'What the wheel gave, and what came of its vouchers' })
  @ApiOkResponse({ standardSchema: wheelStatisticsResponseSchema })
  async statistics(
    @Query({ schema: periodQuerySchema }) period: z.output<typeof periodQuerySchema>,
  ): Promise<IWheelStatistics> {
    return this.queryBus.execute(new GetWheelStatisticsQuery(periodOf(period)));
  }

  @Post('prizes')
  @ApiOperation({ summary: 'Add a prize to the wheel' })
  @ApiCreatedResponse({ standardSchema: wheelPrizeResponseSchema })
  add(
    @Body({ schema: wheelPrizeTermsSchema }) terms: WheelPrizeTermsDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IWheelPrize> {
    return this.commandBus.execute(new AddWheelPrizeCommand(userId, terms));
  }

  @Put('prizes/:prizeId')
  @ApiOperation({ summary: 'Replace the terms of a prize, for the spins from now on' })
  @ApiOkResponse({ standardSchema: wheelPrizeResponseSchema })
  change(
    @Param('prizeId', { schema: idSchema }) id: number,
    @Body({ schema: wheelPrizeTermsSchema }) terms: WheelPrizeTermsDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IWheelPrize> {
    return this.commandBus.execute(new ChangeWheelPrizeCommand(id, userId, terms));
  }

  @Delete('prizes/:prizeId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Take a prize off the wheel for good; what was won stays' })
  @ApiNoContentResponse()
  remove(@Param('prizeId', { schema: idSchema }) id: number, @CurrentActor() { userId }: IActor): Promise<void> {
    return this.commandBus.execute(new RemoveWheelPrizeCommand(id, userId));
  }
}
