import { Query } from '@nestjs/cqrs';
import type { IProductPageView } from '../product-card.view.js';

export class GetProductPageQuery extends Query<IProductPageView> {
  /** `key`: the id, the public UUID or the slug. */
  constructor(readonly key: number | string) {
    super();
  }
}
