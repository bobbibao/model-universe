import { Query } from '@nestjs/cqrs';
import type { IConditionCase } from '../../../../domain/condition-cases/condition-case.policy.js';
import type { IUnitDescription } from '../../../condition-cases/services/condition-case.resolver.js';

/** The product the shop sells in exactly this condition, for the pickers of a condition. */
export class MatchUnitQuery extends Query<IConditionCase> {
  constructor(readonly unit: IUnitDescription) {
    super();
  }
}
