import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ProductsFacade } from '../../../../../catalog/products/index.js';
import { GIFT_REPOSITORY, type IGiftRepository } from '../../ports/gift.repository.interface.js';
import { type IGiftView, ListOrderGiftsQuery } from './list-order-gifts.query.js';

@QueryHandler(ListOrderGiftsQuery)
export class ListOrderGiftsHandler implements IQueryHandler<ListOrderGiftsQuery> {
  constructor(
    @Inject(GIFT_REPOSITORY) private readonly gifts: IGiftRepository,
    private readonly products: ProductsFacade,
  ) {}

  async execute(): Promise<IGiftView[]> {
    const gifts = await this.gifts.list();
    const found = await this.products.findSaleItems([...new Set(gifts.flatMap(({ productIds }) => productIds))]);
    return gifts.map((gift) => ({
      ...gift,
      products: gift.productIds.flatMap((productId) => {
        const product = found.get(productId);
        return product ? { id: product.id, name: product.name, imageUrl: product.imageUrl } : [];
      }),
    }));
  }
}
