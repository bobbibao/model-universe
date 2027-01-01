import { Controller, Get, Query } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import {
  type IFinishedCase,
  SearchCasesQuery,
} from '../../application/approvals/queries/search-cases/search-cases.query.js';
import { finishedCasesResponseSchema, type SearchCasesDto, searchCasesSchema } from '../dto/agent-proposal.dto.js';

/** What the pages "Tri thức của AI" and "Hiệu quả cải tiến" show, in our own words. */
@ApiTags('agent')
@RequirePermission('agent:read')
@Controller({ path: 'admin/agent/cases', version: '1' })
export class AdminAgentCasesController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  @ApiOperation({
    summary: 'The knowledge of the agent, its finished proposals with their measured results and lessons',
  })
  @ApiOkResponse({ standardSchema: finishedCasesResponseSchema })
  list(
    @Query({ schema: searchCasesSchema }) { q, limit }: SearchCasesDto,
    @CurrentActor() { userId }: IActor,
  ): Promise<readonly IFinishedCase[]> {
    return this.queryBus.execute(new SearchCasesQuery(q, limit, userId));
  }
}
