import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IConditionCase } from '../../../../domain/condition-cases/condition-case.policy.js';
import { ConditionCaseResolver } from '../../../condition-cases/services/condition-case.resolver.js';
import { MatchUnitQuery } from './match-unit.query.js';

@QueryHandler(MatchUnitQuery)
export class MatchUnitHandler implements IQueryHandler<MatchUnitQuery> {
  constructor(private readonly resolver: ConditionCaseResolver) {}

  execute({ unit }: MatchUnitQuery): Promise<IConditionCase> {
    return this.resolver.describe(unit);
  }
}
