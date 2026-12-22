import { Body, Controller, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { RequestRefundCommand } from '../../application/commands/request-refund/request-refund.command.js';
import type { IRefundView } from '../../application/views/refund.view.js';
import { orderIdSchema } from '../dto/order-payment.dto.js';
import { requestedRefundResponseSchema, type RequestRefundDto, requestRefundSchema } from '../dto/refund.dto.js';

/** The customer's own cancelled orders; someone else's order is a 404. */
@ApiTags('payments')
@SignedIn()
@Controller({ path: 'orders/:orderId/refunds', version: '1' })
export class OrderRefundController {
  constructor(private readonly commandBus: CommandBus) {}

  @Post()
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Ask for the money of a cancelled order back, to an account the customer names' })
  @ApiOkResponse({ standardSchema: requestedRefundResponseSchema })
  async request(
    @Param('orderId', { schema: orderIdSchema }) entityId: number,
    @Body({ schema: requestRefundSchema }) refund: RequestRefundDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() { userId }: IActor,
  ): Promise<Pick<IRefundView, 'id' | 'status' | 'amountVnd' | 'createdAt'>> {
    const request = { ...refund, purpose: 'purchase_refund', entityId, requestKey, requestedByUserId: userId } as const;
    const { id, status, amountVnd, createdAt } = await this.commandBus.execute(
      new RequestRefundCommand(request, userId),
    );
    return { id, status, amountVnd, createdAt };
  }
}
