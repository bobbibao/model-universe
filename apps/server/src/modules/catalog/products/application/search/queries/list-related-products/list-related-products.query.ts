import { Query } from '@nestjs/cqrs';
import type { RelatedReason } from '../../../../domain/search/related-products.policy.js';
import type { IProductCard } from '../product-card.view.js';

export interface IRelatedProductView {
  readonly product: IProductCard;
  /** What it has in common with the product. */
  readonly reason: RelatedReason;
}

export class ListRelatedProductsQuery extends Query<IRelatedProductView[]> {
  constructor(readonly key: number | string) {
    super();
  }
}
