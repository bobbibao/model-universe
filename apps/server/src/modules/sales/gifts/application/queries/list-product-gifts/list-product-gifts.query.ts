import { Query } from '@nestjs/cqrs';
import type { IGift } from '../../../domain/gift.policy.js';

export type ProductGift = Pick<IGift, 'id' | 'name' | 'imageUrl' | 'minOrderVnd' | 'isPerItem'>;

/** What a customer can get with a product, and from which order on. */
export class ListProductGiftsQuery extends Query<ProductGift[]> {
  constructor(readonly productId: number) {
    super();
  }
}
