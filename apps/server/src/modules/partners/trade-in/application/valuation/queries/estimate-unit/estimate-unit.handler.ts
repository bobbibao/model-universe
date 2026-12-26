import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { estimateBuyback } from '../../../../domain/buybacks/buyback-price.policy.js';
import { TradeProductsFacade } from '../../../../../../catalog/products/index.js';
import { ConditionCaseResolver } from '../../../condition-cases/services/condition-case.resolver.js';
import { EstimateUnitQuery, type IUnitEstimate } from './estimate-unit.query.js';

@QueryHandler(EstimateUnitQuery)
export class EstimateUnitHandler implements IQueryHandler<EstimateUnitQuery> {
  constructor(
    private readonly products: TradeProductsFacade,
    private readonly resolver: ConditionCaseResolver,
  ) {}

  async execute({ unit, declaredIssues, hasSeriousDamage }: EstimateUnitQuery): Promise<IUnitEstimate> {
    const conditionCase = await this.resolver.describe(unit);
    const { productId, salePriceVnd, approvedAt } = conditionCase;
    const product = productId === null ? null : await this.products.find(productId);
    const isApproved = approvedAt !== null;
    return {
      conditionCase,
      referenceProduct: product && { id: product.id, name: product.name, sku: product.sku, priceVnd: salePriceVnd },
      estimate: estimateBuyback(salePriceVnd, declaredIssues, {
        hasSeriousDamage,
        isApproved,
        isConditionMatched: isApproved,
      }),
    };
  }
}
