import { Body, Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { type Command, CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import {
  DecideDisposalCommand,
  type DisposalDecision,
} from '../../application/pawns/commands/decide-disposal/decide-disposal.command.js';
import { RequestPawnRefundCommand } from '../../application/pawns/commands/request-pawn-refund/request-pawn-refund.command.js';
import { SubmitPawnCommand } from '../../application/pawns/commands/submit-pawn/submit-pawn.command.js';
import {
  type PawnStep,
  TakePawnStepCommand,
} from '../../application/pawns/commands/take-pawn-step/take-pawn-step.command.js';
import { GetPawnQuery } from '../../application/pawns/queries/get-pawn/get-pawn.query.js';
import { ListPawnsQuery } from '../../application/pawns/queries/list-pawns/list-pawns.query.js';
import type { IPawnSummary, IPawnView } from '../../application/pawns/queries/pawn.view.js';
import {
  type CaseEvidenceDto,
  caseEvidenceSchema,
  type DecideDisposalDto,
  decideDisposalSchema,
  type OwnPawnActionDto,
  ownPawnActionSchema,
  pawnListResponseSchema,
  pawnResponseSchema,
  type RequestCreditRefundDto,
  requestCreditRefundSchema,
  requestedRefundResponseSchema,
  type SubmitPawnDto,
  submitPawnSchema,
} from '../dto/pawn.dto.js';

type RequestedRefund = IPawnView['refunds'][number];

const toStep = (dto: OwnPawnActionDto): PawnStep => {
  switch (dto.action) {
    case 'accept':
      return { action: dto.action, isDisposalAccepted: dto.disposalTermsAccepted };
    case 'attach_contract':
      return { action: dto.action, evidenceIds: dto.evidenceIds };
    case 'request_extension':
      return { action: dto.action, proposedDueAt: dto.proposedDueAt, reason: dto.details };
    case 'raise_dispute':
    case 'cancel':
      return { action: dto.action, reason: dto.details };
  }
};

const toDecision = (dto: DecideDisposalDto): DisposalDecision => {
  if (dto.decision === 'withdraw') return { decision: dto.decision, reason: dto.details };
  const { decision, evidenceIds, accrualAcknowledged: isAccrualAcknowledged, payoutAccount } = dto;
  return { decision, evidenceIds, isAccrualAcknowledged, payoutAccount };
};

/** Loans on units of the customer; someone else's contract is a 404. */
@ApiTags('trade-in')
@SignedIn()
@Controller({ path: 'pawn', version: '1' })
export class PawnController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The own contracts, the newest first' })
  @ApiOkResponse({ standardSchema: pawnListResponseSchema })
  list(@CurrentActor() { userId }: IActor): Promise<IPawnSummary[]> {
    return this.queryBus.execute(new ListPawnsQuery(userId));
  }

  @Get(':contractId')
  @ApiOperation({ summary: 'One own contract with its balance, payments and history' })
  @ApiOkResponse({ standardSchema: pawnResponseSchema })
  get(
    @Param('contractId', { schema: idSchema }) contractId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<IPawnView> {
    return this.queryBus.execute(new GetPawnQuery(contractId, userId));
  }

  @Post()
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Ask for a loan on a unit' })
  @ApiCreatedResponse({ standardSchema: pawnResponseSchema })
  async submit(
    @Body({ schema: submitPawnSchema }) request: SubmitPawnDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() actor: IActor,
  ): Promise<IPawnView> {
    const contractId = await this.commandBus.execute(new SubmitPawnCommand(actor.userId, requestKey, request));
    return this.get(contractId, actor);
  }

  @Post(':contractId/actions')
  @HttpCode(200)
  @ApiOperation({ summary: 'Accept the terms, send the signed agreement, or ask for another due date' })
  @ApiOkResponse({ standardSchema: pawnResponseSchema })
  act(
    @Param('contractId', { schema: idSchema }) contractId: number,
    @Body({ schema: ownPawnActionSchema }) action: OwnPawnActionDto,
    @CurrentActor() actor: IActor,
  ): Promise<IPawnView> {
    const change = this.changeOf(contractId, action.expectedVersion, actor);
    return this.run(contractId, new TakePawnStepCommand(change, toStep(action)), actor);
  }

  @Post(':contractId/condition-evidence')
  @HttpCode(200)
  @ApiOperation({ summary: 'Send the photos the shop asked for to decide about the conditions' })
  @ApiOkResponse({ standardSchema: pawnResponseSchema })
  addEvidence(
    @Param('contractId', { schema: idSchema }) contractId: number,
    @Body({ schema: caseEvidenceSchema }) { expectedVersion, evidenceIds }: CaseEvidenceDto,
    @CurrentActor() actor: IActor,
  ): Promise<IPawnView> {
    const change = this.changeOf(contractId, expectedVersion, actor);
    const step = { action: 'condition_evidence_added', evidenceIds } as const;
    return this.run(contractId, new TakePawnStepCommand(change, step), actor);
  }

  @Post(':contractId/credit-refund-request')
  @HttpCode(200)
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Ask for prepaid interest back that no interest used' })
  @ApiOkResponse({ standardSchema: requestedRefundResponseSchema })
  async requestCreditRefund(
    @Param('contractId', { schema: idSchema }) entityId: number,
    @Body({ schema: requestCreditRefundSchema }) refund: RequestCreditRefundDto,
    @Headers('idempotency-key') requestKey: string,
    @CurrentActor() { userId }: IActor,
  ): Promise<RequestedRefund> {
    const purpose = 'pawn_credit_refund';
    const request = { ...refund, purpose, entityId, requestKey, requestedByUserId: userId } as const;
    const { id, status, amountVnd, createdAt } = await this.commandBus.execute(
      new RequestPawnRefundCommand(request, userId),
    );
    return { id, status, amountVnd, createdAt };
  }

  @Post(':contractId/disposal/decision')
  @HttpCode(200)
  @ApiOperation({ summary: 'Sign or refuse the statement about the sale of the unit' })
  @ApiOkResponse({ standardSchema: pawnResponseSchema })
  decideDisposal(
    @Param('contractId', { schema: idSchema }) contractId: number,
    @Body({ schema: decideDisposalSchema }) decision: DecideDisposalDto,
    @CurrentActor() actor: IActor,
  ): Promise<IPawnView> {
    const change = this.changeOf(contractId, decision.expectedVersion, actor);
    return this.run(contractId, new DecideDisposalCommand(change, toDecision(decision)), actor);
  }

  private changeOf(requestId: number, expectedVersion: number, { userId }: IActor) {
    return { requestId, expectedVersion, actorUserId: userId, ownerUserId: userId };
  }

  private async run(contractId: number, command: Command<void>, actor: IActor): Promise<IPawnView> {
    await this.commandBus.execute(command);
    return this.get(contractId, actor);
  }
}
