import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#common/domain/errors.js';
import { PricingFacade } from '../../../catalog/pricing/index.js';
import { ProductsFacade } from '../../../catalog/products/index.js';
import type { WishlistDto, WishlistItemDto } from '../dto/wishlist.dto.js';
import { WishlistItemModel } from '../models/wishlist-item.model.js';

@Injectable()
export class WishlistService {
  constructor(
    private readonly products: ProductsFacade,
    private readonly pricing: PricingFacade,
  ) {}

  /** A product that is no longer sold stays in the list and says so. */
  async list(userId: number): Promise<WishlistDto> {
    const rows = await WishlistItemModel.findAll({
      where: { userId },
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
    });
    const products = await this.products.findSaleItems(rows.map(({ productId }) => productId));
    const prices = await this.pricing.salePrices([...products.values()]);
    return rows.flatMap((row) => {
      const { productId } = row;
      const product = products.get(productId);
      const price = prices.get(productId);
      if (!product || !price) return [];
      const { partnerId, slug, name, brandName, imageUrl, listPriceVnd, stock, isSellable } = product;
      const { salePriceVnd, discountPercent } = price;
      return {
        id: row.id as number,
        productId,
        createdAt: (row.createdAt as Date).toISOString(),
        isAvailable: isSellable,
        product: { partnerId, slug, name, brandName, imageUrl, listPriceVnd, salePriceVnd, discountPercent, stock },
      };
    });
  }

  /** Adding a product again answers with the item that is there. */
  async add(userId: number, productId: number): Promise<WishlistItemDto> {
    const product = (await this.products.findSaleItems([productId])).get(productId);
    if (!product?.isSellable) throw new NotFoundError('The product was not found.');
    const [item] = await WishlistItemModel.findOrCreate({ where: { userId, productId } });
    return { id: item.id as number, productId };
  }

  async remove(userId: number, id: number): Promise<void> {
    if (!(await WishlistItemModel.destroy({ where: { id, userId } })))
      throw new NotFoundError('The product is not in the wishlist.');
  }
}
