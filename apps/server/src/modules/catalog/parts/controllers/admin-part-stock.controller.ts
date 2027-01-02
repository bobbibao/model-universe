import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  type CountPartDto,
  countPartSchema,
  type IssuePartDto,
  issuePartSchema,
  type ListMovementsDto,
  listMovementsSchema,
  type MovementPageDto,
  movementPageResponseSchema,
  type PartStockDto,
  partStockResponseSchema,
  type ReceivePartDto,
  receivePartSchema,
} from '../dto/part-stock.dto.js';
import { partUserOf } from '../policies/part-rights.policy.js';
import { PartStockService } from '../services/part-stock.service.js';

@ApiTags('parts')
@Controller({ path: 'admin/part-stock', version: '1' })
export class AdminPartStockController {
  constructor(private readonly stock: PartStockService) {}

  @Get('movements')
  @RequirePermission('parts:read')
  @ApiOperation({ summary: 'Every change of the stock of parts with its reason and who made it, the newest first' })
  @ApiOkResponse({ standardSchema: movementPageResponseSchema })
  listMovements(
    @Query({ schema: listMovementsSchema }) query: ListMovementsDto,
    @CurrentActor() actor: IActor,
  ): Promise<MovementPageDto> {
    return this.stock.listMovements(query, partUserOf(actor));
  }

  @Post(':partId/receipts')
  @RequirePermission('parts:stock')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Units of a part come in, from a supplier or another source' })
  @ApiCreatedResponse({ standardSchema: partStockResponseSchema })
  receive(
    @Param('partId', { schema: idSchema }) partId: number,
    @Body({ schema: receivePartSchema }) receipt: ReceivePartDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() actor: IActor,
  ): Promise<PartStockDto> {
    return this.stock.receive(partId, receipt, partUserOf(actor), requestKey);
  }

  @Post(':partId/issues')
  @RequirePermission('parts:stock')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Units of a part leave without an order: broken, lost, given away' })
  @ApiCreatedResponse({ standardSchema: partStockResponseSchema })
  issue(
    @Param('partId', { schema: idSchema }) partId: number,
    @Body({ schema: issuePartSchema }) issue: IssuePartDto,
    @CurrentActor() actor: IActor,
  ): Promise<PartStockDto> {
    return this.stock.issue(partId, issue, partUserOf(actor));
  }

  @Post(':partId/count')
  @HttpCode(200)
  @RequirePermission('parts:count')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Set the stock of a part to what was counted' })
  @ApiOkResponse({ standardSchema: partStockResponseSchema })
  count(
    @Param('partId', { schema: idSchema }) partId: number,
    @Body({ schema: countPartSchema }) count: CountPartDto,
    @CurrentActor() actor: IActor,
  ): Promise<PartStockDto> {
    return this.stock.count(partId, count, partUserOf(actor));
  }
}
