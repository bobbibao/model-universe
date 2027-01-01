import { Injectable } from '@nestjs/common';
import { NotFoundError } from '#common/domain/errors.js';
import { type IListing, type IProductCard, ProductsFacade } from '../../../catalog/products/index.js';
import { LoyaltyFacade } from '../../loyalty/index.js';
import { OrdersFacade } from '../../../sales/orders/index.js';
import { BehaviorService } from './behavior.service.js';
import type { RecommendationsQueryDto } from '../dto/recommendation.dto.js';
import { type ICandidate, type IRecommendation, recommend, recommendFor } from '../policies/recommendation.policy.js';
import type { RecommendationStrategy, RecommendationSurface } from '../models/recommendation-event.model.js';
import { RecommendationSettingsService } from './recommendation-settings.service.js';
import { type IInterest, type ITaste, tasteOf } from '../policies/taste.policy.js';
import { WishlistItemModel } from '../models/wishlist-item.model.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const BEST_SELLING = { page: 1, perPage: 240 };
const FEATURED = { page: 1, perPage: 60 };
const MAX_WISHLIST = 40;
/** The products last looked at count as much as the cart for what others bought and viewed with them. */
const RECENT_COMPARED = 4;
const FIRST_STRATEGY: Readonly<Record<RecommendationSurface, RecommendationStrategy>> = {
  home: 'for_you',
  product_detail: 'similar',
  cart: 'cart_addon',
  catalog: 'for_you',
  wishlist: 'for_you',
};

interface IRecommendations {
  readonly isEnabled: boolean;
  readonly strategy: RecommendationStrategy;
  readonly items: IRecommendation[];
  readonly sections: ReturnType<typeof recommendFor>;
}
type Listings = ReadonlyMap<number, IListing>;

const candidateOf = (listingId: number, units: readonly IProductCard[]): ICandidate | null => {
  const inStock = units
    .filter(({ stock }) => stock > 0)
    .toSorted((a, b) => a.salePriceVnd - b.salePriceVnd || a.id - b.id);
  const cheapest = inStock[0] ?? units[0];
  if (!cheapest) return null;
  return {
    listingId,
    product: inStock.find(({ itemType }) => itemType === 'new') ?? cheapest,
    priceVnd: cheapest.salePriceVnd,
    stock: inStock.reduce((sum, { stock }) => sum + stock, 0),
    hasPreowned: inStock.some(({ itemType }) => itemType === 'preowned'),
  };
};

const daysSince = (date: Date): number => Math.max(0, (Date.now() - date.getTime()) / DAY_MS);

@Injectable()
export class RecommendationsService {
  constructor(
    private readonly products: ProductsFacade,
    private readonly orders: OrdersFacade,
    private readonly behavior: BehaviorService,
    private readonly settings: RecommendationSettingsService,
    private readonly loyalty: LoyaltyFacade,
  ) {}

  async list(query: RecommendationsQueryDto, userId: number | null): Promise<IRecommendations> {
    const settings = await this.settings.get();
    const { surface } = query;
    const strategy = query.strategy ?? FIRST_STRATEGY[surface];
    if (!settings.isEnabled) return { isEnabled: false, strategy, items: [], sections: [] };

    const [candidates, source, trends, freeShipping] = await Promise.all([
      this.candidates(),
      this.source(query.productId),
      this.behavior.trends(),
      this.loyalty.listFreeShipping(),
    ]);
    const known = await this.products.findListings([...query.cartProductIds, ...query.recentIds]);
    const listingIdsOf = (productIds: readonly number[]) =>
      productIds.flatMap((productId) => known.get(productId)?.id ?? []);
    const cartIds = new Set(listingIdsOf(query.cartProductIds));
    const compared = new Set([
      ...(source ? [source.listingId] : []),
      ...cartIds,
      ...listingIdsOf(query.recentIds).slice(0, RECENT_COMPARED),
    ]);
    const [taste, boughtWith, viewedWith] = await Promise.all([
      this.taste(query, userId, known),
      this.countBoughtWith([...compared]),
      this.behavior.countViewedWith([...compared]),
    ]);
    const context = {
      source,
      inCart: candidates.filter(({ listingId }) => cartIds.has(listingId)),
      excludedIds: cartIds,
      cartSubtotalVnd: query.cartSubtotalVnd,
      freeShipping,
      categoryId:
        candidates.find(({ product }) => product.category?.slug === query.category)?.product.category?.id ?? null,
      search: query.q ?? null,
      maxPriceVnd: query.maxPriceVnd ?? null,
      taste,
      boughtWith,
      viewedWith,
      trends,
      settings,
      limit: query.limit ?? settings.defaultLimit,
    };
    return {
      isEnabled: true,
      strategy,
      items: recommend(candidates, strategy, context),
      sections: recommendFor(surface, candidates, context),
    };
  }

  /** What is in stock: the best selling products and those the shop features, one for each model. */
  private async candidates(): Promise<ICandidate[]> {
    const [bestSelling, featured] = await Promise.all([
      this.products.listForCustomers({ isInStock: true }, BEST_SELLING, 'best_selling'),
      this.products.listForCustomers({ isInStock: true, isFeatured: true }, FEATURED, 'best_selling'),
    ]);
    const cards = new Map([...bestSelling.items, ...featured.items].map((card) => [card.id, card]));
    const listings = await this.products.findListings([...cards.keys()]);
    const units = new Map<number, IProductCard[]>();
    for (const card of cards.values()) {
      const listingId = listings.get(card.id)?.id ?? card.id;
      units.set(listingId, [...(units.get(listingId) ?? []), card]);
    }
    return [...units].flatMap(([listingId, ofListing]) => candidateOf(listingId, ofListing) ?? []);
  }

  private async source(productId: number | undefined): Promise<ICandidate | null> {
    if (productId === undefined) return null;
    try {
      const [page, listings] = await Promise.all([
        this.products.getForCustomers(productId),
        this.products.findListings([productId]),
      ]);
      const candidate = candidateOf(listings.get(productId)?.id ?? page.id, page.products);
      return candidate && { ...candidate, product: page };
    } catch (error) {
      // It is no longer sold: the page can still recommend others.
      if (error instanceof NotFoundError) return null;
      throw error;
    }
  }

  private async countBoughtWith(listingIds: readonly number[]): Promise<ReadonlyMap<number, number>> {
    const compared = await this.products.findListings(listingIds);
    const bought = await this.orders.countBoughtWith([...compared.values()].flatMap(({ unitIds }) => [...unitIds]));
    const listings = await this.products.findListings([...bought.keys()]);
    const counts = new Map<number, number>();
    for (const [productId, count] of bought) {
      const listingId = listings.get(productId)?.id;
      if (listingId !== undefined) counts.set(listingId, (counts.get(listingId) ?? 0) + count);
    }
    return counts;
  }

  private async taste(query: RecommendationsQueryDto, userId: number | null, known: Listings): Promise<ITaste> {
    const [events, wishlist, orders] = await Promise.all([
      this.behavior.listOwn(query.sessionKey ?? null, userId),
      userId === null
        ? []
        : WishlistItemModel.findAll({ where: { userId }, order: [['createdAt', 'DESC']], limit: MAX_WISHLIST }),
      userId === null ? [] : this.orders.listBought(userId),
    ]);
    const listings = new Map([
      ...known,
      ...(await this.products.findListings(
        [...events, ...wishlist, ...orders].flatMap(({ productId }) => productId ?? []),
      )),
    ]);
    const interestIn = (productId: number | null, more: Partial<IInterest>): IInterest[] => {
      const listing = productId === null ? undefined : listings.get(productId);
      if (!listing) return [];
      const { id: listingId, brandName, scale, categoryId, listPriceVnd: priceVnd } = listing;
      return [{ listingId, brandName, scale, categoryId, priceVnd, ...more }];
    };
    const fromEvents = (...types: readonly string[]) =>
      events
        .filter(({ eventType }) => types.includes(eventType))
        .flatMap(({ productId, dwellMs, createdAt }) =>
          interestIn(productId, { dwellMs, ageDays: daysSince(createdAt as Date) }),
        );
    return tasteOf({
      cart: [
        ...query.cartProductIds.flatMap((id) => interestIn(id, { weight: 1.2 })),
        ...fromEvents('add_to_cart', 'rec_add_to_cart'),
      ],
      wishlist: [
        ...fromEvents('wishlist_add'),
        ...wishlist.flatMap(({ productId, createdAt }) =>
          interestIn(productId, { ageDays: daysSince(createdAt as Date) }),
        ),
      ],
      bought: orders.flatMap(({ productId, quantity, unitPriceVnd: priceVnd, orderedAt }) =>
        interestIn(productId, { priceVnd, weight: Math.min(2, quantity), ageDays: daysSince(orderedAt) }),
      ),
      viewed: [
        ...query.recentIds.flatMap((id, index) => interestIn(id, { weight: Math.max(0.4, 1 - index * 0.08) })),
        ...fromEvents('product_view', 'dwell', 'rec_click'),
      ],
      searches: [
        ...(query.q ? [query.q] : []),
        ...query.recentQueries,
        ...events.flatMap(({ searchQuery }) => searchQuery ?? []),
      ],
    });
  }
}
