import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ProductsFacade } from '../../../../../catalog/products/index.js';
import { giftsOfProduct } from '../../../domain/gift.policy.js';
import { GIFT_REPOSITORY, type IGiftRepository } from '../../ports/gift.repository.interface.js';
import { ListProductGiftsQuery, type ProductGift } from './list-product-gifts.query.js';

@QueryHandler(ListProductGiftsQuery)
export class ListProductGiftsHandler implements IQueryHandler<ListProductGiftsQuery> {
  constructor(
    @Inject(GIFT_REPOSITORY) private readonly gifts: IGiftRepository,
    private readonly products: ProductsFacade,
  ) {}

  async execute({ productId }: ListProductGiftsQuery): Promise<ProductGift[]> {
    const product = (await this.products.findSaleItems([productId])).get(productId);
    if (product?.partnerId !== null) return [];
    return giftsOfProduct(await this.gifts.listActive(), productId).map(
      ({ id, name, imageUrl, minOrderVnd, isPerItem }) => ({ id, name, imageUrl, minOrderVnd, isPerItem }),
    );
  }
}
