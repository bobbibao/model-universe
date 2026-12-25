import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type FollowRestockDto,
  followRestockSchema,
  type RestockDto,
  restockResponseSchema,
  type RestocksDto,
  restocksResponseSchema,
} from '../dto/restock.dto.js';
import { RestocksService } from '../services/restocks.service.js';

/** The sold-out products the signed-in customer waits for. */
@ApiTags('restocks')
@SignedIn()
@Controller({ path: 'restocks', version: '1' })
export class RestocksController {
  constructor(private readonly restocks: RestocksService) {}

  @Get()
  @ApiOperation({ summary: 'The products the customer waits for or was told about, the latest first' })
  @ApiOkResponse({ standardSchema: restocksResponseSchema })
  list(@CurrentActor() { userId }: IActor): Promise<RestocksDto> {
    return this.restocks.list(userId);
  }

  @Put(':productId')
  @ApiOperation({ summary: 'Wait for a sold-out product, or stop waiting' })
  @ApiOkResponse({ standardSchema: restockResponseSchema })
  follow(
    @Param('productId', { schema: idSchema }) productId: number,
    @Body({ schema: followRestockSchema }) { isActive }: FollowRestockDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<RestockDto> {
    return this.restocks.follow(userId, productId, isActive);
  }
}
