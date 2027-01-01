import { type IFreeShippingTier, nextFreeShipping } from '@mu/domain';
import type { IProductCard } from '../../../catalog/products/index.js';
import type { RecommendationSettings } from '../dto/recommendation-settings.dto.js';
import type { RecommendationStrategy, RecommendationSurface } from '../models/recommendation-event.model.js';
import type { ITaste } from './taste.policy.js';
import { normalized, wordsOf } from './words.policy.js';

export const RECOMMENDATION_REASONS = [
  'category',
  'brand',
  'scale',
  'price',
  'discover',
  'bought_together',
  'viewed_together',
  'personalized_affinity',
  'search_match',
  'budget_friendly',
  'trending_now',
  'freeship_completer',
  'preowned_deal',
] as const;
type RecommendationReason = (typeof RECOMMENDATION_REASONS)[number];

/** A model on sale. */
export interface ICandidate {
  readonly listingId: number;
  /** The condition that is shown: a new one when there is one. */
  readonly product: IProductCard;
  /** The lowest price of what is in stock. */
  readonly priceVnd: number;
  /** Of all its conditions. */
  readonly stock: number;
  readonly hasPreowned: boolean;
}

/** By listing. */
type Counts = ReadonlyMap<number, number>;

export interface IRecommendationContext {
  /** The product whose page is open. */
  readonly source: ICandidate | null;
  readonly inCart: readonly ICandidate[];
  readonly excludedIds: ReadonlySet<number>;
  readonly cartSubtotalVnd: number;
  /** The free shipping codes everybody can use now. */
  readonly freeShipping: readonly IFreeShippingTier[];
  readonly categoryId: number | null;
  readonly search: string | null;
  readonly maxPriceVnd: number | null;
  readonly taste: ITaste;
  readonly boughtWith: Counts;
  readonly viewedWith: Counts;
  /** 0 to 1: how much customers do with it these days. */
  readonly trends: Counts;
  readonly settings: RecommendationSettings;
  readonly limit: number;
}

export interface IRecommendation {
  readonly product: IProductCard;
  readonly reason: RecommendationReason;
  readonly strategy: RecommendationStrategy;
  /** Against the open product, or else against the list price. */
  readonly savingVnd: number | null;
  readonly hasPreownedOption: boolean;
  /** What the cart needs for the next free delivery, when this product fills most of it. */
  readonly freeShippingGapVnd: number | null;
}

const SURFACE_STRATEGIES: Readonly<Record<RecommendationSurface, readonly RecommendationStrategy[]>> = {
  product_detail: ['similar', 'related', 'bought_together', 'budget_alternative', 'for_you'],
  home: ['for_you', 'trending', 'budget_alternative', 'bought_together'],
  cart: ['cart_addon', 'bought_together', 'budget_alternative', 'for_you'],
  catalog: ['for_you', 'trending', 'related', 'budget_alternative'],
  wishlist: ['for_you', 'similar', 'budget_alternative', 'bought_together'],
};

type Weights = RecommendationSettings['weights'];
/** On top of the weights an admin sets. */
const EMPHASIS: Readonly<Record<RecommendationStrategy, Weights>> = {
  for_you: { relevance: 0.9, preference: 1.6, cooccurrence: 1.2, popularity: 1, business: 1 },
  similar: { relevance: 1.8, preference: 0.6, cooccurrence: 0.8, popularity: 0.6, business: 0.8 },
  related: { relevance: 1.3, preference: 1, cooccurrence: 1.2, popularity: 0.9, business: 1 },
  bought_together: { relevance: 1.1, preference: 0.8, cooccurrence: 2.2, popularity: 0.9, business: 1 },
  trending: { relevance: 0.7, preference: 0.7, cooccurrence: 0.8, popularity: 2.2, business: 1.2 },
  budget_alternative: { relevance: 1.4, preference: 0.9, cooccurrence: 0.6, popularity: 0.8, business: 1.5 },
  cart_addon: { relevance: 1.2, preference: 1, cooccurrence: 1.6, popularity: 1, business: 1.8 },
};
const PARTS = ['relevance', 'preference', 'cooccurrence', 'popularity', 'business'] as const;
/** Only so many of one brand and scale, unless nothing else is left. */
const MIXED: ReadonlySet<RecommendationStrategy> = new Set<RecommendationStrategy>(['for_you', 'trending', 'related']);

const clamp = (value: number, max: number): number => Math.min(max, Math.max(0, value));
const highest = (counts: ReadonlyMap<unknown, number>): number => Math.max(1, ...counts.values());
/** The distance of two prices; 0 is the same price. */
const distanceOf = (a: number, b: number): number => Math.abs(Math.log(a / b));

const modelOf = ({ product: { modelFamilyId, modelCode, brandName }, listingId }: ICandidate): string => {
  if (modelFamilyId !== null) return `family:${modelFamilyId}`;
  return modelCode ? `${normalized(brandName)}:${normalized(modelCode)}` : `listing:${listingId}`;
};

const freeShippingGap = ({
  cartSubtotalVnd,
  freeShipping,
}: Pick<IRecommendationContext, 'cartSubtotalVnd' | 'freeShipping'>): number | null => {
  if (cartSubtotalVnd <= 0) return null;
  const next = nextFreeShipping(freeShipping, cartSubtotalVnd);
  return next ? next.minOrderVnd - cartSubtotalVnd : null;
};

/** What the open product, the cart, the category and the search have in common with a candidate. */
const comparerOf = ({ source, inCart, categoryId, search, taste }: IRecommendationContext) => {
  const near = source ? [source, ...inCart] : inCart;
  const brands = new Set(near.map(({ product }) => normalized(product.brandName)));
  const scales = new Set(near.map(({ product }) => product.scale?.trim() ?? ''));
  const activeCategoryId = source?.product.category?.id ?? categoryId;
  const categories = new Set([activeCategoryId, ...inCart.map(({ product }) => product.category?.id ?? null)]);
  const searched = new Set(wordsOf(search));
  const nearWords = new Set([
    ...near.flatMap(({ product }) => wordsOf(product.name)),
    ...wordsOf(source?.product.modelCode ?? null),
    ...searched,
  ]);
  const comparedVnd = source?.priceVnd ?? taste.prices?.preferredVnd ?? 0;

  return ({ product, priceVnd }: ICandidate) => {
    const words = [...new Set([...wordsOf(product.name), ...wordsOf(product.modelCode)])];
    const brand = normalized(product.brandName);
    const scale = product.scale?.trim() ?? '';
    const shared = words.filter((word) => nearWords.has(word)).length;
    return {
      words,
      brand,
      scale,
      isSameCategory: product.category !== null && categories.has(product.category.id),
      isSameBrand: brand !== '' && brands.has(brand),
      isSameScale: scale !== '' && scales.has(scale),
      isSameAssembly: source?.product.assemblyState === product.assemblyState,
      isSearched: words.some((word) => searched.has(word)),
      sharedWords: shared / Math.max(1, Math.min(nearWords.size, words.length)),
      priceDistance: comparedVnd > 0 ? distanceOf(priceVnd, comparedVnd) : null,
    };
  };
};
type Likeness = ReturnType<ReturnType<typeof comparerOf>>;

const relevanceOf = (like: Likeness, strategy: RecommendationStrategy): number => {
  const isNextInLine =
    strategy === 'related' && like.isSameCategory && like.isSameBrand && !like.isSameScale && like.scale !== '';
  const closeness = like.priceDistance === null ? 0.4 : Math.max(0, 1 - like.priceDistance);
  return clamp(
    (like.isSameCategory ? 36 : 0) +
      (like.isSameBrand ? 24 : 0) +
      (like.isSameScale ? 16 : 0) +
      clamp(like.sharedWords * 22, 22) +
      closeness * 14 +
      (like.isSameAssembly ? 4 : 0) +
      (isNextInLine ? 10 : 0),
    100,
  );
};

/** 0 to 1 each: how much the customer likes its category, brand, scale and words. */
const likingOf = (taste: ITaste, { product }: ICandidate, { brand, scale, words }: Likeness) => ({
  category: product.category ? (taste.categories.get(product.category.id) ?? 0) / highest(taste.categories) : 0,
  brand: (taste.brands.get(brand) ?? 0) / highest(taste.brands),
  scale: (taste.scales.get(scale) ?? 0) / highest(taste.scales),
  words: words.reduce((sum, word) => sum + (taste.words.get(word) ?? 0), 0) / highest(taste.words),
});

const priceFit = ({ prices }: ITaste, priceVnd: number): number => {
  if (!prices) return 0.5;
  if (priceVnd >= prices.minVnd && priceVnd <= prices.maxVnd) return 1;
  return Math.max(0, 1 - distanceOf(priceVnd, prices.preferredVnd));
};

const popularityOf = ({ product: { sold, rating, reviewCount } }: ICandidate, trend: number): number => {
  const rated = reviewCount > 0 ? (rating / 5) * Math.min(20, 8 + Math.log1p(reviewCount) * 5) : 6;
  return clamp(Math.min(45, Math.log1p(sold) * 10) + trend * 15 + rated, 100);
};

const stockPoints = (stock: number): number => {
  if (stock >= 5) return 20;
  return stock >= 2 ? 12 : 5;
};

/** The models that fit best, each once; the same input always gives the same answer. */
export const recommend = (
  candidates: readonly ICandidate[],
  strategy: RecommendationStrategy,
  context: IRecommendationContext,
): IRecommendation[] => {
  const { source, inCart, excludedIds, taste, boughtWith, viewedWith, trends, settings, limit } = context;
  const compare = comparerOf(context);
  const comparedVnd = source?.priceVnd ?? taste.prices?.preferredVnd ?? 0;
  const ceilingVnd =
    context.maxPriceVnd ?? (comparedVnd > 0 ? Math.round(comparedVnd * settings.budgetRatio) : Number.MAX_SAFE_INTEGER);
  const gapVnd = settings.enableFreeshipGapAddons ? freeShippingGap(context) : null;
  const weights = PARTS.map((part) => settings.weights[part] * EMPHASIS[strategy][part]);
  const weightSum = Math.max(
    1,
    weights.reduce((sum, weight) => sum + weight, 0),
  );

  const isOffered = ({ listingId, stock, priceVnd, hasPreowned, product }: ICandidate): boolean => {
    if (stock <= 0 || priceVnd <= 0 || excludedIds.has(listingId) || listingId === source?.listingId) return false;
    if (strategy !== 'budget_alternative' || (hasPreowned && priceVnd < product.listPriceVnd)) return true;
    return priceVnd <= ceilingVnd && (comparedVnd <= 0 || priceVnd < comparedVnd);
  };

  const scored = candidates.filter(isOffered).map((candidate) => {
    const { listingId, product, priceVnd, stock, hasPreowned } = candidate;
    const like = compare(candidate);
    const relevance = relevanceOf(like, strategy);

    const liking = likingOf(taste, candidate, like);
    const fit = priceFit(taste, priceVnd);
    const preference = taste.isUnknown
      ? relevance * 0.6 + fit * 25
      : liking.category * 32 + liking.brand * 28 + liking.scale * 16 + Math.min(1.5, liking.words) * 18 + fit * 14;

    const bought = boughtWith.get(listingId) ?? 0;
    const viewed = viewedWith.get(listingId) ?? 0;
    const cooccurrence =
      bought + viewed > 0
        ? (bought / highest(boughtWith)) * 65 + (viewed / highest(viewedWith)) * 35
        : ((like.isSameCategory ? 0.35 : 0) + (like.isSameBrand ? 0.25 : 0) + (like.isSameScale ? 0.2 : 0)) * 45;

    const trend = trends.get(listingId) ?? 0;
    const isCheaper = comparedVnd > 0 && priceVnd < comparedVnd;
    const savingVnd = (isCheaper ? comparedVnd : product.listPriceVnd) - priceVnd;
    const isFilling = gapVnd !== null && product.partnerId === null && priceVnd >= gapVnd * 0.5;
    const isGapFilled = isFilling && priceVnd >= gapVnd && priceVnd <= gapVnd * 2.2;
    const freeShippingGapVnd = isFilling && priceVnd <= gapVnd * 2.2 ? gapVnd : null;
    const partGap = freeShippingGapVnd === null ? 0 : 15;
    const business =
      30 +
      stockPoints(stock) +
      (product.partnerId === null ? 15 : 0) +
      (product.isFeatured ? 10 : 0) +
      (product.salePriceVnd < product.listPriceVnd ? Math.min(18, product.discountPercent * 0.8) : 0) +
      (settings.preferInStockPreowned && hasPreowned ? 12 : 0) +
      (strategy === 'budget_alternative' && isCheaper
        ? Math.min(0.65, Math.max(0.05, savingVnd / comparedVnd)) * 45
        : 0) +
      (isGapFilled ? 30 : partGap);

    const parts = [
      relevance,
      clamp(preference, 100),
      clamp(cooccurrence, 100),
      popularityOf(candidate, trend),
      clamp(business, 100),
    ];
    const sum = parts.reduce((total, part, index) => total + part * (weights[index] ?? 0), 0);
    const penalty =
      (taste.boughtIds.has(listingId) ? 25 : 0) + (strategy === 'for_you' && taste.viewedIds.has(listingId) ? 3 : 0);

    const isLiked = !taste.isUnknown && Math.max(liking.brand, liking.category, liking.scale) >= 0.5;
    const reasons: readonly [boolean, RecommendationReason][] = [
      [strategy === 'cart_addon' && freeShippingGapVnd !== null, 'freeship_completer'],
      [bought > 0, 'bought_together'],
      [viewed > 0 && (strategy === 'bought_together' || strategy === 'for_you'), 'viewed_together'],
      [strategy === 'budget_alternative' && product.itemType === 'preowned', 'preowned_deal'],
      [strategy === 'budget_alternative', 'budget_friendly'],
      [like.isSearched, 'search_match'],
      [strategy === 'for_you' && isLiked, 'personalized_affinity'],
      [strategy === 'trending' && (product.sold >= 3 || product.isFeatured), 'trending_now'],
      [like.isSameCategory, 'category'],
      [like.isSameBrand, 'brand'],
      [like.isSameScale, 'scale'],
      [like.priceDistance !== null && like.priceDistance < 0.3, 'price'],
    ];
    const recommendation: IRecommendation = {
      product,
      reason: reasons.find(([applies]) => applies)?.[1] ?? 'discover',
      strategy,
      savingVnd: savingVnd > 0 ? savingVnd : null,
      hasPreownedOption: hasPreowned,
      freeShippingGapVnd,
    };
    const viewedTier = viewed > 0 ? 1 : 0;
    return {
      recommendation,
      listingId,
      model: modelOf(candidate),
      cluster: `${like.brand}:${like.scale}`,
      // What customers really bought or looked at together comes first there.
      tier: strategy === 'bought_together' ? (bought > 0 ? 2 : viewedTier) : 0,
      score: Number((sum / weightSum - penalty).toFixed(2)),
    };
  });
  scored.sort((a, b) => b.tier - a.tier || b.score - a.score || a.listingId - b.listingId);

  const seen = new Set((source ? [source, ...inCart] : inCart).map(modelOf));
  const clusters = new Map<string, number>();
  const chosen: IRecommendation[] = [];
  const later: typeof scored = [];
  const choose = ({ model, recommendation }: (typeof scored)[number]) => {
    if (seen.has(model) || chosen.length >= limit) return;
    seen.add(model);
    chosen.push(recommendation);
  };
  for (const item of scored) {
    const inCluster = clusters.get(item.cluster) ?? 0;
    if (seen.has(item.model)) continue;
    if (MIXED.has(strategy) && inCluster >= settings.maxPerBrandScale) {
      later.push(item);
      continue;
    }
    clusters.set(item.cluster, inCluster + 1);
    choose(item);
  }
  later.forEach(choose);
  return chosen;
};

/** The groups a place in the shop shows; one without a product is left out. */
export const recommendFor = (
  surface: RecommendationSurface,
  candidates: readonly ICandidate[],
  context: IRecommendationContext,
): { readonly strategy: RecommendationStrategy; readonly items: IRecommendation[] }[] =>
  SURFACE_STRATEGIES[surface]
    .map((strategy) => ({ strategy, items: recommend(candidates, strategy, context) }))
    .filter(({ items }) => items.length > 0);
