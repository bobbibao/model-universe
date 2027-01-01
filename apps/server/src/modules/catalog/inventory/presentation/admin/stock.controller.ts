import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  AdjustStockCommand,
  type IStockAdjustmentResult,
} from '../../application/commands/adjust-stock/adjust-stock.command.js';
import { ReceiveStockCommand } from '../../application/commands/receive-stock/receive-stock.command.js';
import { TransferStockCommand } from '../../application/commands/transfer-stock/transfer-stock.command.js';
import { GetStockImportQuery } from '../../application/queries/get-stock-import/get-stock-import.query.js';
import {
  type IStockAdjustmentView,
  ListStockAdjustmentsQuery,
} from '../../application/queries/list-stock-adjustments/list-stock-adjustments.query.js';
import { ListStockLotsQuery } from '../../application/queries/list-stock-lots/list-stock-lots.query.js';
import { ListStockImportsQuery } from '../../application/queries/list-stock-imports/list-stock-imports.query.js';
import type { IStockImportView } from '../../application/queries/stock-import.view.js';
import {
  type AdjustStockDto,
  adjustStockSchema,
  type ListStockImportsDto,
  listStockImportsSchema,
  type ReceiveStockDto,
  receiveStockSchema,
  stockAdjustmentResultResponseSchema,
  stockAdjustmentsResponseSchema,
  stockImportPageResponseSchema,
  stockImportResponseSchema,
  stockLotsResponseSchema,
  type TransferStockDto,
  transferStockSchema,
} from '../dto/stock.dto.js';

@ApiTags('inventory')
@Controller({ path: 'admin', version: '1' })
export class StockController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('stock-imports')
  @RequirePermission('inventory:read')
  @ApiOperation({ summary: 'Stock imports: receipts of goods, the newest first' })
  @ApiOkResponse({ standardSchema: stockImportPageResponseSchema })
  listImports(
    @Query({ schema: listStockImportsSchema }) { supplierId, productId, ...page }: ListStockImportsDto,
  ): Promise<IPage<IStockImportView>> {
    return this.queryBus.execute(new ListStockImportsQuery(page, supplierId, productId));
  }

  @Get('stock-imports/:stockImportId')
  @RequirePermission('inventory:read')
  @ApiOperation({ summary: 'One stock import with its products' })
  @ApiOkResponse({ standardSchema: stockImportResponseSchema })
  getImport(@Param('stockImportId', { schema: idSchema }) stockImportId: number): Promise<IStockImportView> {
    return this.queryBus.execute(new GetStockImportQuery(stockImportId));
  }

  @Post('stock-imports')
  @RequirePermission('inventory:manage')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Take in goods of a supplier: adds to the stock and keeps the price as the latest cost' })
  @ApiCreatedResponse({ standardSchema: stockImportResponseSchema })
  async receive(
    @Body({ schema: receiveStockSchema }) receipt: ReceiveStockDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() { userId }: IActor,
  ): Promise<IStockImportView> {
    const items = receipt.items.map((item) => ({ ...item, location: null }));
    const goods = { ...receipt, source: null, items };
    const id = await this.commandBus.execute(new ReceiveStockCommand(goods, userId, requestKey));
    return this.queryBus.execute(new GetStockImportQuery(id));
  }

  @Post('stock-adjustments')
  @HttpCode(200)
  @RequirePermission('inventory:manage')
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Correct the stock of one or more products without a receipt or an order, all or none' })
  @ApiOkResponse({ standardSchema: stockAdjustmentResultResponseSchema })
  adjust(
    @Body({ schema: adjustStockSchema }) { items, correction, reason, note }: AdjustStockDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IStockAdjustmentResult> {
    return this.commandBus.execute(new AdjustStockCommand(items, correction, { reason, note }, userId));
  }

  @Post('stock-transfers')
  @HttpCode(204)
  @RequirePermission('inventory:manage')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Move units to the product of the same model in another condition' })
  @ApiNoContentResponse()
  transfer(
    @Body({ schema: transferStockSchema }) transfer: TransferStockDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new TransferStockCommand(transfer, userId, requestKey));
  }

  @Get('products/:productId/stock-lots')
  @RequirePermission('inventory:manage')
  @ApiOperation({ summary: 'Received quantities, costs and remaining units by lot for one shop product' })
  @ApiOkResponse({ standardSchema: stockLotsResponseSchema })
  listLots(@Param('productId', { schema: idSchema }) productId: number) {
    return this.queryBus.execute(new ListStockLotsQuery(productId));
  }

  @Get('products/:productId/stock-adjustments')
  @RequirePermission('inventory:read')
  @ApiOperation({ summary: 'The latest stock corrections of a product, the newest first' })
  @ApiOkResponse({ standardSchema: stockAdjustmentsResponseSchema })
  listAdjustments(@Param('productId', { schema: idSchema }) productId: number): Promise<IStockAdjustmentView[]> {
    return this.queryBus.execute(new ListStockAdjustmentsQuery(productId));
  }
}
