import { Query } from '@nestjs/cqrs';
import type { IBuybackEstimate, IIssue } from '../../../../domain/buyback-price.policy.js';
import type { IConditionCase } from '../../../../domain/condition-case.policy.js';
import type { IUnitDescription } from '../../../units/condition-case.resolver.js';
import type { IPricedProductSummary } from '../../../request.view.js';

export interface IUnitEstimate {
  readonly conditionCase: IConditionCase;
  readonly referenceProduct: (Omit<IPricedProductSummary, 'priceVnd'> & { readonly priceVnd: number | null }) | null;
  readonly estimate: IBuybackEstimate;
}

/** What the shop would pay for a unit, before the customer sends a request. */
export class EstimateUnitQuery extends Query<IUnitEstimate> {
  constructor(
    readonly unit: IUnitDescription,
    readonly declaredIssues: readonly IIssue[],
    readonly hasSeriousDamage: boolean,
  ) {
    super();
  }
}
