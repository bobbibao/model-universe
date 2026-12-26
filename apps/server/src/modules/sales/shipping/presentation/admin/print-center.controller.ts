import { Body, Controller, Get, Header, Param, Post, Query, StreamableFile } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { PrintLabelsCommand } from '../../application/labels/commands/print-labels/print-labels.command.js';
import {
  FindCarrierLabelsQuery,
  type ICarrierLabels,
} from '../../application/labels/queries/find-carrier-labels/find-carrier-labels.query.js';
import { GetBatchListQuery } from '../../application/labels/queries/get-batch-list/get-batch-list.query.js';
import { GetLabelSheetQuery } from '../../application/labels/queries/get-label-sheet/get-label-sheet.query.js';
import {
  GetPrintQueueQuery,
  type IPrintQueue,
} from '../../application/labels/queries/get-print-queue/get-print-queue.query.js';
import {
  type IPrintBatchView,
  ListPrintBatchesQuery,
} from '../../application/labels/queries/list-print-batches/list-print-batches.query.js';
import {
  carrierLabelsResponseSchema,
  printBatchesResponseSchema,
  printedBatchResponseSchema,
  type PrintLabelsDto,
  printLabelsSchema,
  type PrintQueueDto,
  printQueueResponseSchema,
  printQueueSchema,
} from '../dto/print-center.dto.js';

/** Labels at the end of the day. */
@ApiTags('shipping')
@RequirePermission('shipping:read')
@Controller({ path: 'admin/shipping', version: '1' })
export class PrintCenterController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('print-queue')
  @ApiOperation({ summary: 'The labels of the parcels at the shop, and paid orders that still need a waybill' })
  @ApiOkResponse({ standardSchema: printQueueResponseSchema })
  queue(@Query({ schema: printQueueSchema }) { state, day }: PrintQueueDto): Promise<IPrintQueue> {
    return this.queryBus.execute(new GetPrintQueueQuery(state, day));
  }

  @Get('print-batches')
  @ApiOperation({ summary: 'What was printed lately, the newest first' })
  @ApiOkResponse({ standardSchema: printBatchesResponseSchema })
  batches(): Promise<IPrintBatchView[]> {
    return this.queryBus.execute(new ListPrintBatchesQuery());
  }

  @Post('print-batches')
  @RequirePermission('shipping:process')
  @ApiOperation({ summary: 'Note these labels as printed; the files of the batch are then ready to download' })
  @ApiCreatedResponse({ standardSchema: printedBatchResponseSchema })
  async print(
    @Body({ schema: printLabelsSchema }) { shipmentIds, size: paper }: PrintLabelsDto,
    @CurrentActor() { userId }: IActor,
  ) {
    const batch = await this.commandBus.execute(new PrintLabelsCommand(userId, shipmentIds, paper));
    const { id, size, labelCount, reprintCount, createdAt } = batch;
    return { id, size, labelCount, reprintCount, createdAt };
  }

  @Get('print-batches/:batchId/labels.pdf')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'The labels of a batch, one for each parcel' })
  @ApiProduces('application/pdf')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async labels(@Param('batchId', { schema: idSchema }) batchId: number): Promise<StreamableFile> {
    const disposition = `inline; filename="nhan-giao-hang-dot-${batchId}.pdf"`;
    const pdf = await this.queryBus.execute(new GetLabelSheetQuery(batchId));
    return new StreamableFile(pdf, { type: 'application/pdf', disposition });
  }

  @Get('print-batches/:batchId/orders.csv')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'The parcels of a batch as a list for a spreadsheet' })
  @ApiProduces('text/csv')
  @ApiOkResponse({ schema: { type: 'string' } })
  async list(@Param('batchId', { schema: idSchema }) batchId: number): Promise<StreamableFile> {
    const disposition = `attachment; filename="don-giao-hang-dot-${batchId}.csv"`;
    const csv = await this.queryBus.execute(new GetBatchListQuery(batchId));
    return new StreamableFile(Buffer.from(csv), { type: 'text/csv; charset=utf-8', disposition });
  }

  @Get('print-batches/:batchId/carrier-labels')
  @ApiOperation({ summary: "The carriers' own labels of a batch" })
  @ApiOkResponse({ standardSchema: carrierLabelsResponseSchema })
  carrierLabels(@Param('batchId', { schema: idSchema }) batchId: number): Promise<ICarrierLabels> {
    return this.queryBus.execute(new FindCarrierLabelsQuery({ batchId }));
  }

  @Get('shipments/:shipmentId/carrier-label')
  @ApiOperation({ summary: "The carrier's own label of one waybill" })
  @ApiOkResponse({ standardSchema: carrierLabelsResponseSchema })
  carrierLabel(@Param('shipmentId', { schema: idSchema }) shipmentId: number): Promise<ICarrierLabels> {
    return this.queryBus.execute(new FindCarrierLabelsQuery({ shipmentId }));
  }
}
