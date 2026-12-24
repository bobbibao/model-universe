import { Query } from '@nestjs/cqrs';
import type { ISalePrice } from '../../../../../catalog/pricing/index.js';
import type { ISaleItem } from '../../../../../catalog/products/index.js';
import type { ICartLine } from '../../../domain/cart.js';
import type { ISignedQuote } from '../../../domain/cart-quote.js';
import type { ICart, IPricedCart } from '../../services/cart.pricer.js';

/** Never what the product cost the shop. */
type CartProduct = ISalePrice &
  Pick<
    ISaleItem,
    | 'id'
    | 'slug'
    | 'name'
    | 'brandName'
    | 'imageUrl'
    | 'partnerId'
    | 'listPriceVnd'
    | 'condition'
    | 'itemType'
    | 'modelFamilyId'
    | 'conditionNodeIds'
    | 'conditionLabels'
  >;

type CartBenefits = Omit<IPricedCart['benefits'], 'snapshot' | 'ruleVersion' | 'policyVersion'>;

export interface ICartView extends CartBenefits {
  /** An order with its id is refused when anything shown here changed; `null` while a line cannot be bought. */
  readonly quote: ISignedQuote | null;
  readonly lines: readonly (ICartLine & { readonly product: CartProduct | null })[];
  readonly subtotalVnd: number;
  /** The goods of the shop itself: benefits count only on these. */
  readonly benefitSubtotalVnd: number;
  /** Without the delivery. */
  readonly totalVnd: number;
  readonly itemCount: number;
  readonly hasIssues: boolean;
}

/** What a cart costs now. Changes nothing: the cart itself lives in the browser. */
export class QuoteCartQuery extends Query<ICartView> {
  constructor(readonly cart: ICart) {
    super();
  }
}
