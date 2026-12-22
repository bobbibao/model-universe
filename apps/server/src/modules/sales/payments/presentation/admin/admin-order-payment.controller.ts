import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../../../../../platform/auth/access.decorator.js';
import type { IActor } from '../../../../../platform/auth/actor.interface.js';
import { CurrentActor } from '../../../../../platform/auth/current-actor.decorator.js';
import { ReconcilePaymentLinksCommand } from '../../application/commands/reconcile-payment-links/reconcile-payment-links.command.js';
import { RecordCollectionCommand } from '../../application/commands/record-collection/record-collection.command.js';
import { RecordVerifiedTransferCommand } from '../../application/commands/record-verified-transfer/record-verified-transfer.command.js';
import {
  GetPaymentStatusQuery,
  type IPaymentStatusView,
} from '../../application/queries/get-payment-status/get-payment-status.query.js';
import {
  orderIdSchema,
  type RecordCollectionDto,
  recordCollectionSchema,
  type RecordPrepaymentDto,
  recordPrepaymentSchema,
} from '../dto/order-payment.dto.js';
import { paymentStatusResponseSchema } from '../dto/payment-status.dto.js';

@ApiTags('payments')
@Controller({ path: 'admin/orders/:orderId', version: '1' })
export class AdminOrderPaymentController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('payment')
  @RequirePermission('payments:read')
  @ApiOperation({ summary: 'What the order still needs, and its open QR' })
  @ApiOkResponse({ standardSchema: paymentStatusResponseSchema })
  status(@Param('orderId', { schema: orderIdSchema }) id: number): Promise<IPaymentStatusView> {
    return this.queryBus.execute(new GetPaymentStatusQuery({ type: 'order', id }));
  }

  @Post('prepayments')
  @HttpCode(200)
  @RequirePermission('payments:record')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Record a bank transfer staff verified: the upfront amount or a top-up' })
  @ApiOkResponse({ standardSchema: paymentStatusResponseSchema })
  async recordPrepayment(
    @Param('orderId', { schema: orderIdSchema }) id: number,
    @Body({ schema: recordPrepaymentSchema }) { kind, amountVnd, externalReference, reason }: RecordPrepaymentDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IPaymentStatusView> {
    const money = { amountVnd, externalReference, reason };
    await this.commandBus.execute(new RecordVerifiedTransferCommand(id, userId, kind, money));
    return this.status(id);
  }

  @Post('collection')
  @HttpCode(200)
  @RequirePermission('payments:record')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Confirm the cash on delivery of a delivered order' })
  @ApiOkResponse({ standardSchema: paymentStatusResponseSchema })
  async recordCollection(
    @Param('orderId', { schema: orderIdSchema }) id: number,
    @Body({ schema: recordCollectionSchema }) { amountVnd, externalReference, reason }: RecordCollectionDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IPaymentStatusView> {
    await this.commandBus.execute(new RecordCollectionCommand(id, userId, { amountVnd, externalReference, reason }));
    return this.status(id);
  }

  @Post('payment/reconcile')
  @HttpCode(200)
  @RequirePermission('payments:record')
  @ApiOperation({ summary: 'Ask the provider about the open QRs of the order' })
  @ApiOkResponse({ standardSchema: paymentStatusResponseSchema })
  async reconcile(@Param('orderId', { schema: orderIdSchema }) id: number): Promise<IPaymentStatusView> {
    await this.commandBus.execute(new ReconcilePaymentLinksCommand({ type: 'order', id }));
    return this.status(id);
  }
}
