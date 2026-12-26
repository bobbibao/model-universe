import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '#platform/auth/access.decorator.js';
import { MatchUnitQuery } from '../../application/valuation/queries/match-unit/match-unit.query.js';
import type { IConditionCase } from '../../domain/condition-cases/condition-case.policy.js';
import { conditionCaseResponse, type MatchUnitDto, matchUnitSchema } from '../dto/trade-in.dto.js';
import { LimitRequests } from '#platform/http/request-limit.decorator.js';

@ApiTags('trade-in')
@Public()
@Controller({ path: 'condition-cases', version: '1' })
export class ConditionCaseController {
  constructor(private readonly queryBus: QueryBus) {}

  @Post('match')
  @LimitRequests({ name: 'match-unit', max: 600 })
  @HttpCode(200)
  @ApiOperation({ summary: 'The product sold in exactly this condition, with its selling price; never a cost' })
  @ApiOkResponse({ standardSchema: conditionCaseResponse })
  match(@Body({ schema: matchUnitSchema }) unit: MatchUnitDto): Promise<IConditionCase> {
    return this.queryBus.execute(new MatchUnitQuery(unit));
  }
}
