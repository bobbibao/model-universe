import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { DecideProposalCommand } from '../../application/approvals/commands/decide-proposal/decide-proposal.command.js';
import {
  GetProposalQuery,
  type IProposalView,
} from '../../application/approvals/queries/get-proposal/get-proposal.query.js';
import {
  type IWaitingProposal,
  ListProposalsQuery,
} from '../../application/approvals/queries/list-proposals/list-proposals.query.js';
import {
  type DecideProposalDto,
  decideProposalSchema,
  proposalResponseSchema,
  threadIdSchema,
  waitingProposalsResponseSchema,
} from '../dto/agent-proposal.dto.js';

/** What the agent proposes, in our own words. The inbox of the admin site also follows a run and edits an option. */
@ApiTags('agent')
@RequirePermission('agent:read')
@Controller({ path: 'admin/agent/proposals', version: '1' })
export class AdminAgentProposalsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The proposals of the agent that wait for an approval, the latest first' })
  @ApiOkResponse({ standardSchema: waitingProposalsResponseSchema })
  list(@CurrentActor() { userId }: IActor): Promise<readonly IWaitingProposal[]> {
    return this.queryBus.execute(new ListProposalsQuery(userId));
  }

  @Get(':threadId')
  @ApiOperation({ summary: 'A proposal of the agent with its options, what each would do and cost' })
  @ApiOkResponse({ standardSchema: proposalResponseSchema })
  get(
    @Param('threadId', { schema: threadIdSchema }) threadId: string,
    @CurrentActor() { userId }: IActor,
  ): Promise<IProposalView> {
    return this.queryBus.execute(new GetProposalQuery(threadId, userId));
  }

  @Post(':threadId/decision')
  @HttpCode(204)
  @RequirePermission('agent:manage')
  @ApiOperation({ summary: 'Approve an option of a proposal, reject the proposal, or answer the agent' })
  @ApiNoContentResponse()
  decide(
    @Param('threadId', { schema: threadIdSchema }) threadId: string,
    @Body({ schema: decideProposalSchema }) wanted: DecideProposalDto,
    @CurrentActor() { userId, hasStepUp = false }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new DecideProposalCommand(threadId, wanted, { userId, hasStepUp }));
  }
}
