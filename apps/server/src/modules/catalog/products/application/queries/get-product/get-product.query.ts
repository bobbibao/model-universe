import { Query } from '@nestjs/cqrs';
import type { IProductView } from '../product.view.js';

export class GetProductQuery extends Query<IProductView> {
  constructor(readonly productId: number) {
    super();
  }
}
