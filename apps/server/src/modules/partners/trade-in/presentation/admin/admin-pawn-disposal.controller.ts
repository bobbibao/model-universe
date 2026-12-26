import { Body, Controller, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { type Command, CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InvalidRequestError } from '#common/domain/errors.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { ApplyDisposalCommand } from '../../application/pawns/commands/apply-disposal/apply-disposal.command.js';
import { OfferDisposalCommand } from '../../application/pawns/commands/offer-disposal/offer-disposal.command.js';
import { RepayDisposalCommand } from '../../application/pawns/commands/repay-disposal/repay-disposal.command.js';
import { RequestPawnRefundCommand } from '../../application/pawns/commands/request-pawn-refund/request-pawn-refund.command.js';
import { GetPawnQuery } from '../../application/pawns/queries/get-pawn/get-pawn.query.js';
import type { IPawnView } from '../../application/pawns/queries/pawn.view.js';
import {
  type ApplyDisposalDto,
  applyDisposalSchema,
  type DisposalPaymentDto,
  disposalPaymentSchema,
  type OfferDisposalDto,
  offerDisposalSchema,
  pawnForAdminResponseSchema,
} from '../dto/pawn.dto.js';

/** After an overdue unit was disposed of and sold: where the money of the sale goes. */
@ApiTags('trade-in')
@RequirePermission('trade-in:manage')
@Controller({ path: 'admin/pawn/:contractId/disposal', version: '1' })
export class AdminPawnDisposalController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post('offer')
  @HttpCode(200)
  @ApiOperation({ summary: 'Show the customer the proceeds of the sale, the costs and what is left' })
  @ApiOkResponse({ standardSchema: pawnForAdminResponseSchema })
  offer(
    @Param('contractId', { schema: idSchema }) requestId: number,
    @Body({ schema: offerDisposalSchema }) offer: OfferDisposalDto,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<IPawnView> {
    const { expectedVersion, orderItemId, costs, agreementText } = offer;
    const change = { requestId, expectedVersion, actorUserId };
    return this.run(requestId, new OfferDisposalCommand(change, { orderItemId, costs, agreementText }));
  }

  @Post('execute')
  @HttpCode(200)
  @ApiOperation({ summary: 'Use the proceeds as the customer signed for' })
  @ApiOkResponse({ standardSchema: pawnForAdminResponseSchema })
  apply(
    @Param('contractId', { schema: idSchema }) requestId: number,
    @Body({ schema: applyDisposalSchema }) { expectedVersion, amendmentReference }: ApplyDisposalDto,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<IPawnView> {
    const change = { requestId, expectedVersion, actorUserId };
    return this.run(requestId, new ApplyDisposalCommand(change, amendmentReference));
  }

  @Post('payment')
  @HttpCode(200)
  @Idempotent()
  @RequirePermission('trade-in:finance')
  @ApiOperation({
    summary: 'Record a repayment of the debt that is left, or ask for the surplus to go to the customer',
  })
  @ApiOkResponse({ standardSchema: pawnForAdminResponseSchema })
  pay(
    @Param('contractId', { schema: idSchema }) requestId: number,
    @Body({ schema: disposalPaymentSchema }) payment: DisposalPaymentDto,
    @CurrentActor() { userId: actorUserId }: IActor,
    @Headers('idempotency-key') requestKey?: string,
  ): Promise<IPawnView> {
    if (payment.kind === 'repayment') {
      const { expectedVersion, amountVnd, externalReference, details: reason } = payment;
      const change = { requestId, expectedVersion, actorUserId };
      return this.run(requestId, new RepayDisposalCommand(change, { amountVnd, externalReference, reason }));
    }
    // The bank reference identifies a repayment; a request for the surplus has only this key.
    if (!requestKey) throw new InvalidRequestError('Send an Idempotency-Key with a request for the surplus.');
    const { amountVnd, reason, account } = payment;
    const purpose = 'pawn_disposal_surplus';
    const request = { purpose, entityId: requestId, amountVnd, reason, account, requestKey } as const;
    return this.run(requestId, new RequestPawnRefundCommand({ ...request, requestedByUserId: actorUserId }));
  }

  private async run(contractId: number, command: Command<unknown>): Promise<IPawnView> {
    await this.commandBus.execute(command);
    return this.queryBus.execute(new GetPawnQuery(contractId));
  }
}
