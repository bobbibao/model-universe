import type { ISaleItem } from '../../../../../catalog/products/index.js';
import type { ISaleCampaign, SaleEventStatus } from '../../../domain/sale-campaign.policy.js';

export interface ISaleEventProduct extends Pick<
  ISaleItem,
  | 'id'
  | 'slug'
  | 'name'
  | 'sku'
  | 'brandName'
  | 'imageUrl'
  | 'scale'
  | 'stock'
  | 'salesChannel'
  | 'rating'
  | 'reviewCount'
  | 'sold'
  | 'condition'
  | 'conditionLabels'
  | 'listPriceVnd'
> {
  /** What a customer pays now. */
  readonly salePriceVnd: number;
  /** Of the event, also before it starts. */
  readonly discountPercent: number;
}

export interface ISaleEventView extends Pick<
  ISaleCampaign,
  'id' | 'kind' | 'title' | 'description' | 'startsAt' | 'endsAt'
> {
  readonly status: SaleEventStatus;
  readonly maximumPercent: number;
  /** The deepest discount comes first. None once the event has ended. */
  readonly products: readonly ISaleEventProduct[];
}
