import { Body, Controller, HttpCode, Inject, Post, VERSION_NEUTRAL } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../../../platform/auth/access.decorator.js';
import { RecordProviderPaymentCommand } from '../../application/commands/record-provider-payment/record-provider-payment.command.js';
import { type IPaymentGateway, PAYMENT_GATEWAY } from '../../application/ports/payment-gateway.interface.js';
import { type WebhookResponseDto, webhookResponseSchema } from '../dto/payment-status.dto.js';

@ApiTags('payments')
@Controller({ path: 'payments/payos/webhook', version: VERSION_NEUTRAL })
export class PayosWebhookController {
  constructor(
    @Inject(PAYMENT_GATEWAY) private readonly gateway: IPaymentGateway,
    private readonly commandBus: CommandBus,
  ) {}

  /** The signature is the proof; the body stays untrusted until the gateway verified it. */
  @Post()
  @HttpCode(200)
  @Public()
  @ApiOperation({ summary: 'payOS reports a payment; its test call and unknown codes are acknowledged' })
  @ApiOkResponse({ standardSchema: webhookResponseSchema })
  async receive(@Body() body: unknown): Promise<WebhookResponseDto> {
    const payment = await this.gateway.verifyWebhook(body);
    return { recorded: payment !== null && (await this.commandBus.execute(new RecordProviderPaymentCommand(payment))) };
  }
}
