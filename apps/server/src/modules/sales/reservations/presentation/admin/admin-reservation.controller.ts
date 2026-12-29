import { Body, Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { type Command, CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { permissionRefusal } from '#platform/auth/permissions.js';
import { idSchema } from '#platform/http/request.schema.js';
import { type IRefundView, type RequestRefundDto, requestRefundSchema, RefundsFacade } from '../../../refunds/index.js';
import { CancelHoldCommand } from '../../application/commands/cancel-hold/cancel-hold.command.js';
import { ConfirmDeliveryCommand } from '../../application/commands/confirm-delivery/confirm-delivery.command.js';
import { DisputeHoldCommand } from '../../application/commands/dispute-hold/dispute-hold.command.js';
import { ExtendHoldCommand } from '../../application/commands/extend-hold/extend-hold.command.js';
import { RecordTransferCommand } from '../../application/commands/record-transfer/record-transfer.command.js';
import { ResolveDisputeCommand } from '../../application/commands/resolve-dispute/resolve-dispute.command.js';
import { ReversePaymentCommand } from '../../application/commands/reverse-payment/reverse-payment.command.js';
import { GetHoldQuery, type IHoldDetailView } from '../../application/queries/get-hold/get-hold.query.js';
import type { IAdminHoldView } from '../../application/queries/hold.view.js';
import { ListHoldsQuery } from '../../application/queries/list-holds/list-holds.query.js';
import {
  adminHoldsResponseSchema,
  type ExtendHoldDto,
  extendHoldSchema,
  holdDetailResponseSchema,
  type ReasonDto,
  reasonSchema,
  type RecordHoldTransferDto,
  recordHoldTransferSchema,
  requestedHoldRefundResponseSchema,
  type ResolveDisputeDto,
  resolveDisputeSchema,
  type ReverseHoldPaymentDto,
  reverseHoldPaymentSchema,
} from '../dto/hold.dto.js';

/** Staff read the holds; every change is an admin's, and money needs the scope of the finance desk. */
@ApiTags('reservations')
@Controller({ path: 'admin/reservations', version: '1' })
export class AdminReservationController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly refunds: RefundsFacade,
  ) {}

  @Get()
  @RequirePermission('reservations:read')
  @ApiOperation({ summary: 'The holds (reserved products) of the shop, the newest first' })
  @ApiOkResponse({ standardSchema: adminHoldsResponseSchema })
  list(): Promise<IAdminHoldView[]> {
    return this.queryBus.execute(new ListHoldsQuery(false));
  }

  @Get('expired')
  @RequirePermission('reservations:read')
  @ApiOperation({ summary: 'Holds past their deadline, the longest overdue first' })
  @ApiOkResponse({ standardSchema: adminHoldsResponseSchema })
  listExpired(): Promise<IAdminHoldView[]> {
    return this.queryBus.execute(new ListHoldsQuery(true));
  }

  @Get(':reservationId')
  @RequirePermission('reservations:read')
  @ApiOperation({ summary: 'One hold with its history; the money only for an admin' })
  @ApiOkResponse({ standardSchema: holdDetailResponseSchema })
  get(
    @Param('reservationId', { schema: idSchema }) id: number,
    @CurrentActor() actor: IActor,
  ): Promise<IHoldDetailView> {
    return this.queryBus.execute(new GetHoldQuery(id, permissionRefusal(actor, 'reservations:manage') === null));
  }

  @Post(':reservationId/payments')
  @HttpCode(200)
  @RequirePermission('reservations:finance')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Record a transfer that was compared with the bank statement' })
  @ApiOkResponse({ standardSchema: holdDetailResponseSchema })
  recordPayment(
    @Param('reservationId', { schema: idSchema }) id: number,
    @Body({ schema: recordHoldTransferSchema }) dto: RecordHoldTransferDto,
    @CurrentActor() actor: IActor,
  ): Promise<IHoldDetailView> {
    const { amountVnd, externalReference, bankEvidenceReference, reason } = dto;
    const transfer = { amountVnd, externalReference, bankEvidenceReference, reason };
    return this.run(id, actor, new RecordTransferCommand(id, actor.userId, transfer));
  }

  @Post(':reservationId/payment-reversals')
  @HttpCode(200)
  @RequirePermission('reservations:finance')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Record that the bank took money back; a hold without an order ends' })
  @ApiOkResponse({ standardSchema: holdDetailResponseSchema })
  reversePayment(
    @Param('reservationId', { schema: idSchema }) id: number,
    @Body({ schema: reverseHoldPaymentSchema }) { amountVnd, externalReference, reason }: ReverseHoldPaymentDto,
    @CurrentActor() actor: IActor,
  ): Promise<IHoldDetailView> {
    const reversal = { amountVnd, externalReference, reason };
    return this.run(id, actor, new ReversePaymentCommand(id, actor.userId, reversal));
  }

  @Post(':reservationId/refunds')
  @HttpCode(200)
  @RequirePermission('reservations:finance')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Ask for the money of an ended hold to go back; a second person decides' })
  @ApiOkResponse({ standardSchema: requestedHoldRefundResponseSchema })
  async requestRefund(
    @Param('reservationId', { schema: idSchema }) entityId: number,
    @Body({ schema: requestRefundSchema }) refund: RequestRefundDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() { userId }: IActor,
  ): Promise<Pick<IRefundView, 'id' | 'status' | 'amountVnd' | 'createdAt'>> {
    const request = { ...refund, purpose: 'hold_refund', entityId, requestKey, requestedByUserId: userId } as const;
    const { id, status, amountVnd, createdAt } = await this.refunds.request(request);
    return { id, status, amountVnd, createdAt };
  }

  @Post(':reservationId/confirm-delivery')
  @HttpCode(200)
  @RequirePermission('reservations:manage')
  @ApiOperation({ summary: 'Make the order the customer asked for; the deposit moves to it once' })
  @ApiOkResponse({ standardSchema: holdDetailResponseSchema })
  confirmDelivery(
    @Param('reservationId', { schema: idSchema }) id: number,
    @CurrentActor() actor: IActor,
  ): Promise<IHoldDetailView> {
    return this.run(id, actor, new ConfirmDeliveryCommand(id, actor.userId));
  }

  @Post(':reservationId/extend')
  @HttpCode(200)
  @RequirePermission('reservations:manage')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Give a running hold more days' })
  @ApiOkResponse({ standardSchema: holdDetailResponseSchema })
  extend(
    @Param('reservationId', { schema: idSchema }) id: number,
    @Body({ schema: extendHoldSchema }) { days, reason }: ExtendHoldDto,
    @CurrentActor() actor: IActor,
  ): Promise<IHoldDetailView> {
    return this.run(id, actor, new ExtendHoldCommand(id, actor.userId, days, reason));
  }

  @Post(':reservationId/cancel')
  @HttpCode(200)
  @RequirePermission('reservations:manage')
  @ApiOperation({ summary: 'End a hold and give its goods back to the stock; the deposit waits for a refund' })
  @ApiOkResponse({ standardSchema: holdDetailResponseSchema })
  cancel(
    @Param('reservationId', { schema: idSchema }) id: number,
    @Body({ schema: reasonSchema }) { reason }: ReasonDto,
    @CurrentActor() actor: IActor,
  ): Promise<IHoldDetailView> {
    return this.run(id, actor, new CancelHoldCommand({ holdId: id }, actor.userId, reason));
  }

  @Post(':reservationId/dispute')
  @HttpCode(200)
  @RequirePermission('reservations:finance')
  @ApiOperation({ summary: 'Stop payments, delivery and refunds until a dispute is resolved' })
  @ApiOkResponse({ standardSchema: holdDetailResponseSchema })
  dispute(
    @Param('reservationId', { schema: idSchema }) id: number,
    @Body({ schema: reasonSchema }) { reason }: ReasonDto,
    @CurrentActor() actor: IActor,
  ): Promise<IHoldDetailView> {
    return this.run(id, actor, new DisputeHoldCommand({ holdId: id }, actor.userId, reason));
  }

  @Post(':reservationId/dispute/resolve')
  @HttpCode(200)
  @RequirePermission('reservations:compliance')
  @ApiOperation({ summary: 'End a dispute with the reference of the decision' })
  @ApiOkResponse({ standardSchema: holdDetailResponseSchema })
  resolveDispute(
    @Param('reservationId', { schema: idSchema }) id: number,
    @Body({ schema: resolveDisputeSchema }) { legalReference, reason }: ResolveDisputeDto,
    @CurrentActor() actor: IActor,
  ): Promise<IHoldDetailView> {
    return this.run(id, actor, new ResolveDisputeCommand(id, actor.userId, legalReference, reason));
  }

  private async run(id: number, actor: IActor, command: Command<void>): Promise<IHoldDetailView> {
    await this.commandBus.execute(command);
    return this.get(id, actor);
  }
}
