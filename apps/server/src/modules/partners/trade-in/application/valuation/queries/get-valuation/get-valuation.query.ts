import { Query } from '@nestjs/cqrs';
import type { IBuybackEstimate } from '../../../../domain/buybacks/buyback-price.policy.js';
import type { ItemType } from '../../../../domain/condition-cases/condition-case.policy.js';
import type { IPawnEstimate } from '../../../../domain/pawns/pawn-interest.policy.js';
import type { ITradeProduct } from '../../../../../../catalog/products/index.js';

/** What the shop pays for a unit, and lends on it. */
export interface IUnitQuote {
  readonly buyback: IBuybackEstimate;
  readonly pawn: IPawnEstimate & {
    /** What the customer would owe after some days. */
    readonly simulation: readonly { readonly days: number; readonly owedVnd: number }[];
  };
}

/** The quote of the product's own condition, and those of both conditions. */
export interface IValuation extends IUnitQuote {
  readonly product: Pick<
    ITradeProduct,
    'id' | 'name' | 'sku' | 'slug' | 'imageUrl' | 'brandName' | 'modelCode' | 'condition' | 'listPriceVnd'
  > & { readonly memberPriceVnd: number };
  readonly conditions: Readonly<Record<ItemType, IUnitQuote>>;
}

/** The quick quote on a product page. */
export class GetValuationQuery extends Query<IValuation> {
  constructor(readonly productId: number) {
    super();
  }
}
