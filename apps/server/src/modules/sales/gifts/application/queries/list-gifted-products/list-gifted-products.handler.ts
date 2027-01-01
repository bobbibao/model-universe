import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PricingFacade } from '../../../../../catalog/pricing/index.js';
import { ProductsFacade } from '../../../../../catalog/products/index.js';
import { giftsFor } from '../../../domain/gift.policy.js';
import { GIFT_REPOSITORY, type IGiftRepository } from '../../ports/gift.repository.interface.js';
import { type IGiftedProducts, ListGiftedProductsQuery } from './list-gifted-products.query.js';

@QueryHandler(ListGiftedProductsQuery)
export class ListGiftedProductsHandler implements IQueryHandler<ListGiftedProductsQuery> {
  constructor(
    @Inject(GIFT_REPOSITORY) private readonly gifts: IGiftRepository,
    private readonly products: ProductsFacade,
    private readonly pricing: PricingFacade,
  ) {}

  async execute({ productIds }: ListGiftedProductsQuery): Promise<IGiftedProducts> {
    const gifts = await this.gifts.listActive();
    if (gifts.length === 0) return { productIds: [] };
    const found = [...(await this.products.findSaleItems(productIds)).values()];
    const own = found.filter(({ partnerId, isSellable, stock }) => partnerId === null && isSellable && stock > 0);
    const prices = await this.pricing.salePrices(own);
    return {
      productIds: own.flatMap((item) => {
        const price = prices.get(item.id);
        if (!price) return [];
        return giftsFor(gifts, [{ item, quantity: 1, lineTotalVnd: price.salePriceVnd }]).length > 0 ? item.id : [];
      }),
    };
  }
}
