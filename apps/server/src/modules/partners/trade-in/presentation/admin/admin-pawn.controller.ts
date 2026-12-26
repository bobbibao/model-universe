import { Body, Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { type Command, CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import { omit } from '#common/domain/omit.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { type Permission, permissionRefusal } from '#platform/auth/permissions.js';
import { idSchema } from '#platform/http/request.schema.js';
import { DecideConditionCaseCommand } from '../../application/condition-cases/commands/decide-condition-case/decide-condition-case.command.js';
import { PublishUnitCommand } from '../../application/units/commands/publish-unit/publish-unit.command.js';
import {
  type RecordedPawnPaymentKind,
  RecordPawnPaymentCommand,
} from '../../application/pawns/commands/record-pawn-payment/record-pawn-payment.command.js';
import {
  type PawnRefundRequest,
  RequestPawnRefundCommand,
} from '../../application/pawns/commands/request-pawn-refund/request-pawn-refund.command.js';
import { TakeIntoStockCommand } from '../../application/units/commands/take-into-stock/take-into-stock.command.js';
import {
  type PawnStep,
  TakePawnStepCommand,
} from '../../application/pawns/commands/take-pawn-step/take-pawn-step.command.js';
import { GetPawnQuery } from '../../application/pawns/queries/get-pawn/get-pawn.query.js';
import { ListPawnsQuery } from '../../application/pawns/queries/list-pawns/list-pawns.query.js';
import type { IPawnSummary, IPawnView } from '../../application/pawns/queries/pawn.view.js';
import { toCaseReview } from '../dto/case-review.mapper.js';
import {
  type PawnActionDto,
  pawnActionSchema,
  pawnForAdminResponseSchema,
  pawnListResponseSchema,
  type PublishPawnDto,
  publishPawnSchema,
  type RecordPawnPaymentDto,
  recordPawnPaymentSchema,
  type RequestCreditRefundDto,
  requestCreditRefundSchema,
  requestedRefundResponseSchema,
} from '../dto/pawn.dto.js';
import {
  type ReviewConditionCaseDto,
  reviewConditionCaseSchema,
  type TakeIntoStockDto,
  takeIntoStockSchema,
} from '../dto/trade-in.dto.js';

/** Steps the owner only gives to some admins. */
const STEP_PERMISSIONS: Partial<Record<PawnActionDto['action'], Permission>> = {
  extension_decision: 'trade-in:finance',
  finance_disposal: 'trade-in:finance',
  compliance_disposal: 'trade-in:compliance',
  resolve_dispute: 'trade-in:compliance',
  record_notice: 'trade-in:compliance',
  title_transfer: 'trade-in:compliance',
};

const toStep = (dto: PawnActionDto): PawnStep => {
  switch (dto.action) {
    case 'quote': {
      const { details: contractText, ...terms } = omit(dto, 'expectedVersion');
      return { ...terms, contractText };
    }
    case 'confirm_contract':
      return { action: dto.action, contractReference: dto.contractReference };
    case 'receive_asset':
      return { action: dto.action, custodyReference: dto.custodyReference, inspection: dto.details };
    case 'extension_decision':
      return { action: dto.action, isAccepted: dto.accepted, reason: dto.details };
    case 'handback':
    case 'mark_dispute':
      return { action: dto.action, reason: dto.details };
    case 'verify_documents':
    case 'resolve_dispute':
    case 'title_transfer':
      return { action: dto.action, reference: dto.details, evidenceIds: dto.evidenceIds };
    case 'record_notice': {
      const { action, servedAt, eligibleAt, evidenceIds, details: reference } = dto;
      return { action, servedAt, eligibleAt, evidenceIds, reference };
    }
    case 'compliance_disposal':
    case 'finance_disposal':
      return { action: dto.action, reference: dto.details };
    case 'dispose':
      return { action: dto.action, reason: dto.details, disposalReference: dto.disposalReference };
  }
};

@ApiTags('trade-in')
@RequirePermission('trade-in:manage')
@Controller({ path: 'admin/pawn', version: '1' })
export class AdminPawnController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'All contracts, the newest first' })
  @ApiOkResponse({ standardSchema: pawnListResponseSchema })
  list(): Promise<IPawnSummary[]> {
    return this.queryBus.execute(new ListPawnsQuery());
  }

  @Get(':contractId')
  @ApiOperation({ summary: 'One contract with its customer, balance and history' })
  @ApiOkResponse({ standardSchema: pawnForAdminResponseSchema })
  get(@Param('contractId', { schema: idSchema }) contractId: number): Promise<IPawnView> {
    return this.queryBus.execute(new GetPawnQuery(contractId));
  }

  @Post(':contractId/actions')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Take a step of the contract that moves no money; some need the finance or compliance scope',
  })
  @ApiOkResponse({ standardSchema: pawnForAdminResponseSchema })
  act(
    @Param('contractId', { schema: idSchema }) requestId: number,
    @Body({ schema: pawnActionSchema }) action: PawnActionDto,
    @CurrentActor() actor: IActor,
  ): Promise<IPawnView> {
    const permission = STEP_PERMISSIONS[action.action];
    const refusal = permission && permissionRefusal(actor, permission);
    if (refusal) throw refusal;
    const change = { requestId, expectedVersion: action.expectedVersion, actorUserId: actor.userId };
    return this.run(requestId, new TakePawnStepCommand(change, toStep(action)));
  }

  @Post(':contractId/condition-case')
  @HttpCode(200)
  @ApiOperation({ summary: 'Decide which product of the shop the unit is priced as' })
  @ApiOkResponse({ standardSchema: pawnForAdminResponseSchema })
  decideCondition(
    @Param('contractId', { schema: idSchema }) requestId: number,
    @Body({ schema: reviewConditionCaseSchema }) review: ReviewConditionCaseDto,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<IPawnView> {
    const change = { requestId, expectedVersion: review.expectedVersion, actorUserId };
    return this.run(requestId, new DecideConditionCaseCommand('pawn', change, toCaseReview(review)));
  }

  @Post(':contractId/disbursement')
  @HttpCode(200)
  @RequirePermission('trade-in:finance')
  @ApiOperation({ summary: 'Record that the loan was paid out; safe to repeat' })
  @ApiOkResponse({ standardSchema: pawnForAdminResponseSchema })
  disburse(
    @Param('contractId', { schema: idSchema }) contractId: number,
    @Body({ schema: recordPawnPaymentSchema }) payment: RecordPawnPaymentDto,
    @CurrentActor() actor: IActor,
  ): Promise<IPawnView> {
    return this.record(contractId, 'disbursement', payment, actor);
  }

  @Post(':contractId/extension-credit')
  @HttpCode(200)
  @RequirePermission('trade-in:finance')
  @ApiOperation({ summary: 'Record interest the customer prepaid for an extension; safe to repeat' })
  @ApiOkResponse({ standardSchema: pawnForAdminResponseSchema })
  prepayExtension(
    @Param('contractId', { schema: idSchema }) contractId: number,
    @Body({ schema: recordPawnPaymentSchema }) payment: RecordPawnPaymentDto,
    @CurrentActor() actor: IActor,
  ): Promise<IPawnView> {
    return this.record(contractId, 'extension_credit', payment, actor);
  }

  @Post(':contractId/redemption')
  @HttpCode(200)
  @RequirePermission('trade-in:finance')
  @ApiOperation({ summary: 'Record a repayment of the loan; safe to repeat' })
  @ApiOkResponse({ standardSchema: pawnForAdminResponseSchema })
  redeem(
    @Param('contractId', { schema: idSchema }) contractId: number,
    @Body({ schema: recordPawnPaymentSchema }) payment: RecordPawnPaymentDto,
    @CurrentActor() actor: IActor,
  ): Promise<IPawnView> {
    return this.record(contractId, 'redemption', payment, actor);
  }

  @Post(':contractId/credit-refund-request')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Ask for unused prepaid interest to go back to the customer' })
  @ApiOkResponse({ standardSchema: requestedRefundResponseSchema })
  async requestCreditRefund(
    @Param('contractId', { schema: idSchema }) entityId: number,
    @Body({ schema: requestCreditRefundSchema }) refund: RequestCreditRefundDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() { userId }: IActor,
  ): Promise<IPawnView['refunds'][number]> {
    const purpose = 'pawn_credit_refund';
    const request: PawnRefundRequest = { ...refund, purpose, entityId, requestKey, requestedByUserId: userId };
    const { id, status, amountVnd, createdAt } = await this.commandBus.execute(new RequestPawnRefundCommand(request));
    return { id, status, amountVnd, createdAt };
  }

  @Post(':contractId/intake')
  @HttpCode(200)
  @ApiOperation({ summary: 'Take a unit the shop owns now into stock, still hidden; safe to repeat' })
  @ApiOkResponse({ standardSchema: pawnForAdminResponseSchema })
  takeIn(
    @Param('contractId', { schema: idSchema }) requestId: number,
    @Body({ schema: takeIntoStockSchema }) receipt: TakeIntoStockDto,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<IPawnView> {
    const { expectedVersion, productId, details: note } = receipt;
    const change = { requestId, expectedVersion, actorUserId };
    return this.run(requestId, new TakeIntoStockCommand('pawn', change, { productId, note }));
  }

  @Post(':contractId/publish')
  @HttpCode(200)
  @ApiOperation({ summary: 'Put the unit on sale' })
  @ApiOkResponse({ standardSchema: pawnForAdminResponseSchema })
  publish(
    @Param('contractId', { schema: idSchema }) requestId: number,
    @Body({ schema: publishPawnSchema }) { expectedVersion }: PublishPawnDto,
    @CurrentActor() { userId: actorUserId }: IActor,
  ): Promise<IPawnView> {
    return this.run(requestId, new PublishUnitCommand('pawn', { requestId, expectedVersion, actorUserId }));
  }

  private record(
    requestId: number,
    kind: RecordedPawnPaymentKind,
    payment: RecordPawnPaymentDto,
    { userId: actorUserId }: IActor,
  ): Promise<IPawnView> {
    const { expectedVersion, amountVnd, externalReference, details: reason } = payment;
    const change = { requestId, expectedVersion, actorUserId };
    return this.run(requestId, new RecordPawnPaymentCommand(change, kind, { amountVnd, externalReference, reason }));
  }

  private async run(contractId: number, command: Command<void>): Promise<IPawnView> {
    await this.commandBus.execute(command);
    return this.get(contractId);
  }
}
