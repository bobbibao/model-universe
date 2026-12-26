import { createHash, timingSafeEqual } from 'node:crypto';
import { Body, Controller, Get, HttpCode, Inject, Post, Query, VERSION_NEUTRAL } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UnauthorizedError } from '#common/domain/errors.js';
import { Public } from '#platform/auth/access.decorator.js';
import { RecordCarrierNoticeCommand } from '../../application/shipments/commands/record-carrier-notice/record-carrier-notice.command.js';
import { CARRIER_GATEWAY, type ICarrierGateway } from '../../application/shipments/ports/carrier-gateway.interface.js';
import {
  type IShippingOptions,
  SHIPPING_OPTIONS,
} from '../../application/settings/ports/shipping-options.interface.js';
import {
  type CarrierNoticeResponseDto,
  carrierNoticeResponseSchema,
  type WebhookTokenDto,
  webhookTokenSchema,
} from '../dto/shipment.dto.js';

const digest = (text: string): Buffer => createHash('sha256').update(text).digest();

/** SuperAI cannot sign its calls: the address holds a secret, and what the body says is looked up at SuperAI. */
@ApiTags('shipping')
@Public()
@Controller({ path: 'shipping/superai/webhook', version: VERSION_NEUTRAL })
export class SuperAiWebhookController {
  constructor(
    @Inject(CARRIER_GATEWAY) private readonly carriers: ICarrierGateway,
    @Inject(SHIPPING_OPTIONS) private readonly options: IShippingOptions,
    private readonly commandBus: CommandBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'SuperAI checks the address when it is registered' })
  @ApiOkResponse({ standardSchema: carrierNoticeResponseSchema })
  check(@Query({ schema: webhookTokenSchema }) { token }: WebhookTokenDto): CarrierNoticeResponseDto {
    this.requireToken(token);
    return { recorded: false };
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'SuperAI reports where a parcel is; unknown waybills are acknowledged' })
  @ApiOkResponse({ standardSchema: carrierNoticeResponseSchema })
  async receive(
    @Query({ schema: webhookTokenSchema }) { token }: WebhookTokenDto,
    @Body() body: unknown,
  ): Promise<CarrierNoticeResponseDto> {
    this.requireToken(token);
    const notice = this.carriers.readNotice(body);
    return { recorded: notice !== null && (await this.commandBus.execute(new RecordCarrierNoticeCommand(notice))) };
  }

  private requireToken(token: string): void {
    const { webhookToken } = this.options;
    if (webhookToken === undefined || !timingSafeEqual(digest(token), digest(webhookToken)))
      throw new UnauthorizedError('This address needs its secret.');
  }
}
