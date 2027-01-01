import { Injectable } from '@nestjs/common';
import { PricingFacade } from '../../../../catalog/pricing/index.js';
import { ProductsFacade } from '../../../../catalog/products/index.js';
import { type ISaleCampaign, statusOf } from '../../domain/sale-campaign.policy.js';
import type { ISaleEventProduct, ISaleEventView } from './queries/sale-event.view.js';

@Injectable()
export class SaleEventPresenter {
  constructor(
    private readonly products: ProductsFacade,
    private readonly pricing: PricingFacade,
  ) {}

  async present(campaign: ISaleCampaign, now: Date): Promise<ISaleEventView> {
    const { id, kind, title, description, startsAt, endsAt } = campaign;
    const status = statusOf(campaign, now);
    const products = status === 'ended' ? [] : await this.productsOf(campaign, status === 'running', now);
    const maximumPercent = products[0]?.discountPercent ?? 0;
    return { id, kind, title, description, startsAt, endsAt, status, maximumPercent, products };
  }

  /** A running event shows what is in stock and really has its price; another discount can be deeper. */
  private async productsOf(campaign: ISaleCampaign, isRunning: boolean, now: Date): Promise<ISaleEventProduct[]> {
    const found = await this.products.findSaleItems(campaign.products.map(({ id }) => id));
    const items = [...found.values()].filter(({ isSellable, partnerId }) => isSellable && partnerId === null);
    const prices = await this.pricing.salePrices(items, { now });
    const percents = new Map(campaign.products.map(({ id, percent }) => [id, percent]));
    return items
      .filter(({ id, stock }) => !isRunning || (stock > 0 && prices.get(id)?.saleEventId === campaign.id))
      .map((item) => ({
        id: item.id,
        slug: item.slug,
        name: item.name,
        sku: item.sku,
        brandName: item.brandName,
        imageUrl: item.imageUrl,
        scale: item.scale,
        stock: item.stock,
        salesChannel: item.salesChannel,
        rating: item.rating,
        reviewCount: item.reviewCount,
        sold: item.sold,
        condition: item.condition,
        conditionLabels: item.conditionLabels,
        listPriceVnd: item.listPriceVnd,
        salePriceVnd: prices.get(item.id)?.salePriceVnd ?? item.listPriceVnd,
        discountPercent: percents.get(item.id) ?? 0,
      }))
      .toSorted((a, b) => b.discountPercent - a.discountPercent || a.id - b.id);
  }
}
