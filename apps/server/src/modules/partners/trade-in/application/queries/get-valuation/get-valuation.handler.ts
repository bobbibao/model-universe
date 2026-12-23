import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { estimateBuyback } from '../../../domain/buyback-price.policy.js';
import { memberPriceVnd } from '../../../domain/catalog-price.policy.js';
import type { ItemType } from '../../../domain/condition-case.policy.js';
import { estimatePawn, owedAfterDaysVnd } from '../../../domain/pawn-interest.policy.js';
import { CATALOG, type ICatalog, type ICatalogProduct } from '../../ports/catalog.interface.js';
import { GetValuationQuery, type IUnitQuote, type IValuation } from './get-valuation.query.js';

const SIMULATED_DAYS = [7, 15, 30] as const;

/** A product gives the price of its own condition only. */
const quote = (product: ICatalogProduct, condition: ItemType): IUnitQuote => {
  const { modelFamilyId, itemTypeKey, isServiceReference, sellingPriceVnd } = product;
  const isReference = modelFamilyId !== null && itemTypeKey === condition && isServiceReference;
  const priceVnd = isReference ? sellingPriceVnd : null;
  const isApproved = product.priceApprovedAt !== null;
  const pawn = estimatePawn(priceVnd, isApproved);
  const { amountVnd } = pawn;
  return {
    buyback: estimateBuyback(priceVnd, [], { isApproved, isConditionMatched: true }),
    pawn: {
      ...pawn,
      simulation: amountVnd ? SIMULATED_DAYS.map((days) => ({ days, owedVnd: owedAfterDaysVnd(amountVnd, days) })) : [],
    },
  };
};

@QueryHandler(GetValuationQuery)
export class GetValuationHandler implements IQueryHandler<GetValuationQuery> {
  constructor(@Inject(CATALOG) private readonly catalog: ICatalog) {}

  async execute({ productId }: GetValuationQuery): Promise<IValuation> {
    const found = await this.catalog.findProduct(productId);
    if (found?.partnerId !== null || !found.isListed) throw new NotFoundError('Product not found.');
    const { id, name, sku, slug, imageUrl, brandName, modelCode, condition, listPriceVnd } = found;
    const conditions = { new: quote(found, 'new'), preowned: quote(found, 'preowned') };
    return {
      product: {
        id,
        name,
        sku,
        slug,
        imageUrl,
        brandName,
        modelCode,
        condition,
        listPriceVnd,
        memberPriceVnd: memberPriceVnd(listPriceVnd),
      },
      ...conditions[found.itemTypeKey],
      conditions,
    };
  }
}
