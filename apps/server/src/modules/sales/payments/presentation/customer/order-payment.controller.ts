import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '../../../../../platform/auth/access.decorator.js';
import type { IActor } from '../../../../../platform/auth/actor.interface.js';
import { CurrentActor } from '../../../../../platform/auth/current-actor.decorator.js';
import { CreatePaymentLinkCommand } from '../../application/commands/create-payment-link/create-payment-link.command.js';
import { ReconcilePaymentLinksCommand } from '../../application/commands/reconcile-payment-links/reconcile-payment-links.command.js';
import type { IPaymentLinkView } from '../../application/views/payment-link.view.js';
import {
  GetPaymentStatusQuery,
  type IPaymentStatusView,
} from '../../application/queries/get-payment-status/get-payment-status.query.js';
import { type CreatePaymentLinkDto, createPaymentLinkSchema, orderIdSchema } from '../dto/order-payment.dto.js';
import { paymentLinkResponseSchema, paymentStatusResponseSchema } from '../dto/payment-status.dto.js';

/** The customer's own orders; someone else's order is a 404. */
@ApiTags('payments')
@SignedIn()
@Controller({ path: 'orders/:orderId', version: '1' })
export class OrderPaymentController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('payment')
  @ApiOperation({ summary: 'What the order still needs, and the QR that can be paid now' })
  @ApiOkResponse({ standardSchema: paymentStatusResponseSchema })
  status(
    @Param('orderId', { schema: orderIdSchema }) id: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IPaymentStatusView> {
    return this.queryBus.execute(new GetPaymentStatusQuery({ type: 'order', id }, userId));
  }

  @Post('payment-link')
  @HttpCode(200)
  @ApiOperation({ summary: 'Open the QR for the upfront amount' })
  @ApiOkResponse({ standardSchema: paymentLinkResponseSchema })
  createLink(
    @Param('orderId', { schema: orderIdSchema }) id: number,
    @Body({ schema: createPaymentLinkSchema }) { locale }: CreatePaymentLinkDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<IPaymentLinkView> {
    return this.commandBus.execute(new CreatePaymentLinkCommand({ type: 'order', id }, userId, locale));
  }

  @Post('payment/reconcile')
  @HttpCode(200)
  @ApiOperation({ summary: 'Ask the provider whether the money arrived, after coming back from the bank' })
  @ApiOkResponse({ standardSchema: paymentStatusResponseSchema })
  async reconcile(
    @Param('orderId', { schema: orderIdSchema }) id: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IPaymentStatusView> {
    const order = { type: 'order', id } as const;
    await this.commandBus.execute(new ReconcilePaymentLinksCommand(order, userId));
    return this.queryBus.execute(new GetPaymentStatusQuery(order, userId));
  }
}
