import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { CheckRefundPayoutCommand } from '../../application/commands/check-refund-payout/check-refund-payout.command.js';
import { ConfirmManualRefundCommand } from '../../application/commands/confirm-manual-refund/confirm-manual-refund.command.js';
import { DecideRefundCommand } from '../../application/commands/decide-refund/decide-refund.command.js';
import { RefundToSourceCommand } from '../../application/commands/refund-to-source/refund-to-source.command.js';
import { RequestRefundCommand } from '../../application/commands/request-refund/request-refund.command.js';
import { SendRefundPayoutCommand } from '../../application/commands/send-refund-payout/send-refund-payout.command.js';
import { type IRefundPage, ListRefundsQuery } from '../../application/queries/list-refunds/list-refunds.query.js';
import {
  type IRefundToSourcePreview,
  PreviewRefundToSourceQuery,
} from '../../application/queries/preview-refund-to-source/preview-refund-to-source.query.js';
import type { IRefundView } from '../../application/queries/refund.view.js';
import {
  beforeRefundSchema,
  type ConfirmManualRefundDto,
  confirmManualRefundSchema,
  type DecideRefundDto,
  decideRefundSchema,
  refundPageResponseSchema,
  refundResponseSchema,
  refundToSourcePreviewResponseSchema,
  type RequestRefundDto,
  requestRefundSchema,
  type SendPayoutDto,
  sendPayoutSchema,
} from '../dto/refund.dto.js';

@ApiTags('refunds')
@Controller({ path: 'admin', version: '1' })
export class AdminRefundController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('refunds')
  @RequirePermission('refunds:manage')
  @ApiOperation({ summary: 'Refunds, the newest first' })
  @ApiQuery({ name: 'before', required: false })
  @ApiOkResponse({ standardSchema: refundPageResponseSchema })
  list(@Query('before', { schema: beforeRefundSchema }) before?: number): Promise<IRefundPage> {
    return this.queryBus.execute(new ListRefundsQuery(before));
  }

  @Post('orders/:orderId/refunds')
  @HttpCode(200)
  @RequirePermission('payments:record')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Request the refund of a cancelled order for its customer, such as a guest' })
  @ApiOkResponse({ standardSchema: refundResponseSchema })
  request(
    @Param('orderId', { schema: idSchema }) entityId: number,
    @Body({ schema: requestRefundSchema }) refund: RequestRefundDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() { userId }: IActor,
  ): Promise<IRefundView> {
    const request = { ...refund, purpose: 'purchase_refund', entityId, requestKey, requestedByUserId: userId } as const;
    return this.commandBus.execute(new RequestRefundCommand(request));
  }

  @Post('refunds/:refundId/decision')
  @HttpCode(200)
  @RequirePermission('refunds:manage')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Approve or reject a refund somebody else requested' })
  @ApiOkResponse({ standardSchema: refundResponseSchema })
  decide(
    @Param('refundId', { schema: idSchema }) refundId: number,
    @Body({ schema: decideRefundSchema }) decision: DecideRefundDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IRefundView> {
    return this.commandBus.execute(new DecideRefundCommand(refundId, { ...decision, reviewerUserId: userId }));
  }

  @Get('orders/:orderId/refund-to-source')
  @RequirePermission('refunds:manage')
  @ApiOperation({ summary: 'What a refund to the account that paid would do now' })
  @ApiOkResponse({ standardSchema: refundToSourcePreviewResponseSchema })
  previewToSource(@Param('orderId', { schema: idSchema }) orderId: number): Promise<IRefundToSourcePreview> {
    return this.queryBus.execute(new PreviewRefundToSourceQuery('purchase_refund', orderId));
  }

  @Post('orders/:orderId/refund-to-source')
  @HttpCode(200)
  @RequirePermission('refunds:manage')
  @Idempotent({ required: true })
  @ApiOperation({
    summary: 'Give everything back to the account that paid: at once within the limits, else after a second approval',
  })
  @ApiOkResponse({ standardSchema: refundResponseSchema })
  refundToSource(
    @Param('orderId', { schema: idSchema }) orderId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IRefundView> {
    return this.commandBus.execute(new RefundToSourceCommand('purchase_refund', orderId, userId));
  }

  @Get('reservations/:reservationId/refund-to-source')
  @RequirePermission('refunds:manage')
  @ApiOperation({ summary: 'What a refund of the deposit of an ended hold to the account that paid would do now' })
  @ApiOkResponse({ standardSchema: refundToSourcePreviewResponseSchema })
  previewHoldToSource(
    @Param('reservationId', { schema: idSchema }) reservationId: number,
  ): Promise<IRefundToSourcePreview> {
    return this.queryBus.execute(new PreviewRefundToSourceQuery('hold_refund', reservationId));
  }

  @Post('reservations/:reservationId/refund-to-source')
  @HttpCode(200)
  @RequirePermission('refunds:manage')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Give the deposit of an ended hold back to the account that paid, within the same limits' })
  @ApiOkResponse({ standardSchema: refundResponseSchema })
  refundHoldToSource(
    @Param('reservationId', { schema: idSchema }) reservationId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IRefundView> {
    return this.commandBus.execute(new RefundToSourceCommand('hold_refund', reservationId, userId));
  }

  @Post('refunds/:refundId/confirmation')
  @HttpCode(200)
  @RequirePermission('refunds:confirm')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'The owner paid the whole refund in the bank app; approves it too when nobody did' })
  @ApiOkResponse({ standardSchema: refundResponseSchema })
  confirm(
    @Param('refundId', { schema: idSchema }) refundId: number,
    @Body({ schema: confirmManualRefundSchema }) { externalReference, photoIds }: ConfirmManualRefundDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IRefundView> {
    return this.commandBus.execute(new ConfirmManualRefundCommand(refundId, userId, externalReference, photoIds));
  }

  @Post('refunds/:refundId/payout')
  @HttpCode(200)
  @RequirePermission('refunds:manage')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Pay an approved refund through payOS; sending it again never pays twice' })
  @ApiOkResponse({ standardSchema: refundResponseSchema })
  sendPayout(
    @Param('refundId', { schema: idSchema }) refundId: number,
    @Body({ schema: sendPayoutSchema }) { expectedVersion }: SendPayoutDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IRefundView> {
    return this.commandBus.execute(new SendRefundPayoutCommand(refundId, expectedVersion, userId));
  }

  @Post('refunds/:refundId/payout/check')
  @HttpCode(200)
  @RequirePermission('refunds:manage')
  @ApiOperation({ summary: 'Ask payOS what became of the payout; sends nothing' })
  @ApiOkResponse({ standardSchema: refundResponseSchema })
  checkPayout(
    @Param('refundId', { schema: idSchema }) refundId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IRefundView> {
    return this.commandBus.execute(new CheckRefundPayoutCommand(refundId, userId));
  }
}
