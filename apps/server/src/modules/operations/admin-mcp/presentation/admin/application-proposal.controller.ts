import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Idempotent } from '@nestjs/idempotency';
import { ApiHeader, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IPage } from '#common/application/page.interface.js';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { idSchema } from '#platform/http/request.schema.js';
import { DecideProposalCommand } from '../../application/commands/decide-proposal/decide-proposal.command.js';
import {
  type IProposalView,
  ListProposalsQuery,
} from '../../application/queries/list-proposals/list-proposals.query.js';
import { type ListProposalsDto, listProposalsSchema, proposalPageResponseSchema } from '../dto/proposal.dto.js';

/** Prices and counts that Claude or ChatGPT proposed. Approving one is changing it. */
@ApiTags('connections')
@RequirePermission('products:manage')
@Controller({ path: 'admin/application-proposals', version: '1' })
export class ApplicationProposalController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({ summary: 'What connected applications propose for products, the newest first' })
  @ApiOkResponse({ standardSchema: proposalPageResponseSchema })
  list(@Query({ schema: listProposalsSchema }) { state, ...page }: ListProposalsDto): Promise<IPage<IProposalView>> {
    return this.queryBus.execute(new ListProposalsQuery(state ? [state] : [], page));
  }

  @Post(':proposalId/approve')
  @HttpCode(204)
  @Idempotent({ required: true })
  @ApiHeader({ name: 'idempotency-key', required: true })
  @ApiOperation({ summary: 'Change the price or the stock as proposed; refused when it changed since' })
  @ApiNoContentResponse()
  approve(
    @Param('proposalId', { schema: idSchema }) proposalId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new DecideProposalCommand(proposalId, 'approved', userId));
  }

  @Post(':proposalId/reject')
  @HttpCode(204)
  @ApiOperation({ summary: 'Close a proposal; nothing changes' })
  @ApiNoContentResponse()
  reject(
    @Param('proposalId', { schema: idSchema }) proposalId: number,
    @CurrentActor() { userId }: IActor,
  ): Promise<void> {
    return this.commandBus.execute(new DecideProposalCommand(proposalId, 'rejected', userId));
  }
}
