import { Query } from '@nestjs/cqrs';
import type { IConditionCase } from '../../../../domain/condition-case.policy.js';
import type { IUnitDescription } from '../../../units/condition-case.resolver.js';

/** The product the shop sells in exactly this condition, for the pickers of a condition. */
export class MatchUnitQuery extends Query<IConditionCase> {
  constructor(readonly unit: IUnitDescription) {
    super();
  }
}
