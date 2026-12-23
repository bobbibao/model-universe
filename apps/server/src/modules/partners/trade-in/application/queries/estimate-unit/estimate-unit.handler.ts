import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { estimateBuyback } from '../../../domain/buyback-price.policy.js';
import { CATALOG, type ICatalog } from '../../ports/catalog.interface.js';
import { ConditionCaseResolver } from '../../services/condition-case.resolver.js';
import { EstimateUnitQuery, type IUnitEstimate } from './estimate-unit.query.js';

@QueryHandler(EstimateUnitQuery)
export class EstimateUnitHandler implements IQueryHandler<EstimateUnitQuery> {
  constructor(
    @Inject(CATALOG) private readonly catalog: ICatalog,
    private readonly resolver: ConditionCaseResolver,
  ) {}

  async execute({ unit, declaredIssues, hasSeriousDamage }: EstimateUnitQuery): Promise<IUnitEstimate> {
    const conditionCase = await this.resolver.describe(unit);
    const { productId, salePriceVnd, approvedAt } = conditionCase;
    const product = productId === null ? null : await this.catalog.findProduct(productId);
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
