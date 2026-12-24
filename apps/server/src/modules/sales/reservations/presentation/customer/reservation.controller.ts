import { Body, Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { type Command, CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { type IPaymentLinkView, paymentLinkResponseSchema, PaymentsFacade } from '../../../payments/index.js';
import { type IRefundView, type RequestRefundDto, requestRefundSchema, RefundsFacade } from '../../../refunds/index.js';
import { AttachEvidenceCommand } from '../../application/commands/attach-evidence/attach-evidence.command.js';
import { CancelHoldCommand } from '../../application/commands/cancel-hold/cancel-hold.command.js';
import { CreateHoldCommand } from '../../application/commands/create-hold/create-hold.command.js';
import { DisputeHoldCommand } from '../../application/commands/dispute-hold/dispute-hold.command.js';
import { RequestDeliveryCommand } from '../../application/commands/request-delivery/request-delivery.command.js';
import { WithdrawDeliveryRequestCommand } from '../../application/commands/withdraw-delivery-request/withdraw-delivery-request.command.js';
import { GetOwnHoldQuery, type IOwnHoldView } from '../../application/queries/get-own-hold/get-own-hold.query.js';
import type { IHoldView } from '../../application/queries/hold.view.js';
import { ListOwnHoldsQuery } from '../../application/queries/list-own-holds/list-own-holds.query.js';
import { type IHoldQuote, QuoteHoldQuery } from '../../application/queries/quote-hold/quote-hold.query.js';
import {
  type AttachEvidenceDto,
  attachEvidenceSchema,
  type CreateHoldDto,
  createHoldSchema,
  holdQuoteResponseSchema,
  holdsResponseSchema,
  ownHoldResponseSchema,
  type PayHoldDto,
  payHoldSchema,
  type QuoteHoldDto,
  quoteHoldSchema,
  type ReasonDto,
  reasonSchema,
  type RequestDeliveryDto,
  requestDeliverySchema,
  requestedHoldRefundResponseSchema,
} from '../dto/hold.dto.js';

/** The customer's own holds; someone else's is a 404. */
@ApiTags('reservations')
@SignedIn()
@Controller({ path: 'reservations', version: '1' })
export class ReservationController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly payments: PaymentsFacade,
    private readonly refunds: RefundsFacade,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The holds of the customer, the newest first' })
  @ApiOkResponse({ standardSchema: holdsResponseSchema })
  list(@CurrentActor() { userId }: IActor): Promise<IHoldView[]> {
    return this.queryBus.execute(new ListOwnHoldsQuery(userId));
  }

  @Post('quote')
  @HttpCode(200)
  @ApiOperation({ summary: 'What holding these goods costs, and the terms to accept' })
  @ApiOkResponse({ standardSchema: holdQuoteResponseSchema })
  quote(
    @Body({ schema: quoteHoldSchema }) request: QuoteHoldDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IHoldQuote> {
    return this.queryBus.execute(new QuoteHoldQuery(userId, request));
  }

  @Post()
  @ApiOperation({ summary: 'Ask for a hold; the goods are held once the deposit arrived' })
  @ApiCreatedResponse({ standardSchema: ownHoldResponseSchema })
  async create(
    @Body({ schema: createHoldSchema }) dto: CreateHoldDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IOwnHoldView> {
    const { requestKey, expectedTotalVnd, productId, quantity, couponCode } = dto;
    const request = { productId, quantity, couponCode };
    const id = await this.commandBus.execute(new CreateHoldCommand(userId, requestKey, request, expectedTotalVnd));
    return this.get(id, { userId });
  }

  @Get(':reservationId')
  @ApiOperation({ summary: 'One hold, with its payments and its history' })
  @ApiOkResponse({ standardSchema: ownHoldResponseSchema })
  get(
    @Param('reservationId', { schema: idSchema }) id: number,
    @CurrentActor() { userId }: Pick<IActor, 'userId'>,
  ): Promise<IOwnHoldView> {
    return this.queryBus.execute(new GetOwnHoldQuery(id, userId));
  }

  @Post(':reservationId/payment-link')
  @HttpCode(200)
  @ApiOperation({ summary: 'Open the QR for the part the customer wants to pay now' })
  @ApiOkResponse({ standardSchema: paymentLinkResponseSchema })
  pay(
    @Param('reservationId', { schema: idSchema }) id: number,
    @Body({ schema: payHoldSchema }) { amountVnd, locale }: PayHoldDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IPaymentLinkView> {
    return this.payments.openLinkFor({ type: 'reservation', id }, userId, amountVnd, locale);
  }

  @Post(':reservationId/payment/reconcile')
  @HttpCode(200)
  @ApiOperation({ summary: 'Ask the provider whether the money arrived, after coming back from the bank' })
  @ApiOkResponse({ standardSchema: ownHoldResponseSchema })
  async reconcile(
    @Param('reservationId', { schema: idSchema }) id: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IOwnHoldView> {
    await this.payments.reconcile({ type: 'reservation', id }, userId);
    return this.get(id, { userId });
  }

  @Post(':reservationId/evidence')
  @HttpCode(200)
  @ApiOperation({ summary: 'Add photos of a transfer made by hand; staff still look at the bank' })
  @ApiOkResponse({ standardSchema: ownHoldResponseSchema })
  attachEvidence(
    @Param('reservationId', { schema: idSchema }) id: number,
    @Body({ schema: attachEvidenceSchema }) { evidenceIds }: AttachEvidenceDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IOwnHoldView> {
    return this.run(id, userId, new AttachEvidenceCommand(id, userId, evidenceIds));
  }

  @Post(':reservationId/delivery')
  @HttpCode(200)
  @ApiOperation({ summary: 'Ask for the goods, delivered or at the shop; staff make the order' })
  @ApiOkResponse({ standardSchema: ownHoldResponseSchema })
  requestDelivery(
    @Param('reservationId', { schema: idSchema }) id: number,
    @Body({ schema: requestDeliverySchema }) { deliveryMethod, recipient }: RequestDeliveryDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IOwnHoldView> {
    return this.run(id, userId, new RequestDeliveryCommand(id, userId, deliveryMethod, recipient));
  }

  @Post(':reservationId/cancel-delivery')
  @HttpCode(200)
  @ApiOperation({ summary: 'Take back a delivery request staff did not confirm' })
  @ApiOkResponse({ standardSchema: ownHoldResponseSchema })
  cancelDelivery(
    @Param('reservationId', { schema: idSchema }) id: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IOwnHoldView> {
    return this.run(id, userId, new WithdrawDeliveryRequestCommand(id, userId));
  }

  @Post(':reservationId/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'End an unpaid hold, or ask the shop to end a paid one' })
  @ApiOkResponse({ standardSchema: ownHoldResponseSchema })
  cancel(
    @Param('reservationId', { schema: idSchema }) id: number,
    @Body({ schema: reasonSchema }) { reason }: ReasonDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IOwnHoldView> {
    return this.run(id, userId, new CancelHoldCommand({ holdId: id, ownerUserId: userId }, userId, reason));
  }

  @Post(':reservationId/dispute')
  @HttpCode(200)
  @ApiOperation({ summary: 'Disagree about a hold; the shop has to answer' })
  @ApiOkResponse({ standardSchema: ownHoldResponseSchema })
  dispute(
    @Param('reservationId', { schema: idSchema }) id: number,
    @Body({ schema: reasonSchema }) { reason }: ReasonDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IOwnHoldView> {
    return this.run(id, userId, new DisputeHoldCommand({ holdId: id, ownerUserId: userId }, userId, reason));
  }

  @Post(':reservationId/refunds')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Ask for the money of an ended hold back, to an account the customer names' })
  @ApiOkResponse({ standardSchema: requestedHoldRefundResponseSchema })
  async requestRefund(
    @Param('reservationId', { schema: idSchema }) entityId: number,
    @Body({ schema: requestRefundSchema }) refund: RequestRefundDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() { userId }: IActor,
  ): Promise<Pick<IRefundView, 'id' | 'status' | 'amountVnd' | 'createdAt'>> {
    const request = { ...refund, purpose: 'hold_refund', entityId, requestKey, requestedByUserId: userId } as const;
    const { id, status, amountVnd, createdAt } = await this.refunds.request(request, userId);
    return { id, status, amountVnd, createdAt };
  }

  private async run(id: number, userId: number, command: Command<void>): Promise<IOwnHoldView> {
    await this.commandBus.execute(command);
    return this.get(id, { userId });
  }
}
