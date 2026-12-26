import { Injectable } from '@nestjs/common';
import { CategoriesService } from '../../../../categories/index.js';
import { ConditionsFacade } from '../../../../conditions/index.js';
import type { ICatalogProduct } from '../ports/product.catalog.interface.js';
import type { IAdminProductCard, IProductCard } from '../queries/product-card.view.js';
import { SalePricesRegistry } from '../../prices/services/sale-prices.registry.js';

/** Adds to products the price of today, the category and the conditions in words. */
@Injectable()
export class ProductCards {
  constructor(
    private readonly salePrices: SalePricesRegistry,
    private readonly categories: CategoriesService,
    private readonly conditions: ConditionsFacade,
  ) {}

  /** In the same order. */
  async of(products: readonly ICatalogProduct[]): Promise<IProductCard[]> {
    if (!products.length) return [];
    const [prices, categories, nodes] = await Promise.all([
      this.salePrices.prices.salePrices(products),
      this.categories.byId(),
      this.conditions.nodes(),
    ]);
    return products.map((product) => {
      const price = prices.get(product.id);
      if (!price) throw new Error(`Product ${product.id} has no sale price.`);
      return {
        id: product.id,
        uuid: product.uuid,
        slug: product.slug,
        name: product.name,
        brandName: product.brandName,
        modelCode: product.modelCode,
        scale: product.scale,
        category: product.categoryId === null ? null : (categories.get(product.categoryId) ?? null),
        partnerId: product.partnerId,
        modelFamilyId: product.modelFamilyId,
        itemType: product.itemType,
        conditionNodeIds: product.conditionNodeIds,
        conditionLabels: this.conditions.labelsOf(product.conditionNodeIds, nodes),
        conditionPercent: product.conditionPercent,
        assemblyState: product.assemblyState,
        imageUrl: product.imageUrl,
        stock: product.stock,
        sold: product.sold,
        rating: product.rating,
        reviewCount: product.reviewCount,
        isFeatured: product.isFeatured,
        salesChannel: product.salesChannel,
        listPriceVnd: product.listPriceVnd,
        isListPriceVerified: product.isListPriceVerified,
        salePriceVnd: price.salePriceVnd,
        discountPercent: price.discountPercent,
        discountEndsAt: price.discountEndsAt,
        saleEventId: price.saleEventId,
        updatedAt: product.updatedAt,
      };
    });
  }

  /** By product id, with what only staff may see. */
  async forStaff(products: readonly ICatalogProduct[]): Promise<ReadonlyMap<number, IAdminProductCard>> {
    const cards = new Map((await this.of(products)).map((card) => [card.id, card]));
    return new Map(
      products.flatMap((product) => {
        const card = cards.get(product.id);
        if (!card) return [];
        const { sku, importPriceVnd, sellingPriceVnd, isArchived, listingStatus, inventoryStatus } = product;
        const { receivedAt, createdAt } = product;
        const staffOnly = {
          ...{ sku, importPriceVnd, sellingPriceVnd, isArchived, listingStatus, inventoryStatus },
          ...{ receivedAt, createdAt },
          needsReview: product.needsReview,
        };
        return [[product.id, { ...card, ...staffOnly }]];
      }),
    );
  }
}
