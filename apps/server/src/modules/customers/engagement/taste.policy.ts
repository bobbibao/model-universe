import { normalized, wordsOf } from './words.policy.js';

/** One product somebody showed interest in. */
export interface IInterest {
  readonly listingId: number;
  readonly brandName: string | null;
  readonly scale: string | null;
  readonly categoryId: number | null;
  readonly priceVnd: number | null;
  /** Instead of the weight of its kind. */
  readonly weight?: number;
  readonly dwellMs?: number | null;
  readonly ageDays?: number;
}

export interface IInterests {
  readonly cart: readonly IInterest[];
  readonly wishlist: readonly IInterest[];
  readonly bought: readonly IInterest[];
  readonly viewed: readonly IInterest[];
  readonly searches: readonly string[];
}

/** What somebody likes, by how strongly. */
export interface ITaste {
  readonly categories: ReadonlyMap<number, number>;
  readonly brands: ReadonlyMap<string, number>;
  readonly scales: ReadonlyMap<string, number>;
  readonly words: ReadonlyMap<string, number>;
  readonly boughtIds: ReadonlySet<number>;
  readonly viewedIds: ReadonlySet<number>;
  /** `null` until a price is known. */
  readonly prices: { readonly minVnd: number; readonly preferredVnd: number; readonly maxVnd: number } | null;
  /** Too little is known to say what they like. */
  readonly isUnknown: boolean;
}

/** How much a sign says, and after how many days only half of it. */
const SIGNS = {
  cart: { weight: 4.8, halfLifeDays: 7 },
  wishlist: { weight: 4, halfLifeDays: 30 },
  bought: { weight: 5, halfLifeDays: 60 },
  viewed: { weight: 1.8, halfLifeDays: 14 },
} as const;
const SEARCH_WEIGHT = 2.6;
const DWELL_MS_PER_POINT = 15_000;
const MAX_DWELL_POINTS = 2;
const KNOWN_FROM = 1.5;

const add = <K>(weights: Map<K, number>, key: K, weight: number) => weights.set(key, (weights.get(key) ?? 0) + weight);

const priceBand = (samples: readonly { readonly priceVnd: number; readonly weight: number }[]): ITaste['prices'] => {
  const sorted = samples.toSorted((a, b) => a.priceVnd - b.priceVnd);
  const total = sorted.reduce((sum, { weight }) => sum + weight, 0);
  const at = (share: number): number => {
    let reached = 0;
    const found = sorted.find(({ weight }) => (reached += weight) >= total * share);
    return (found ?? sorted.at(-1))?.priceVnd ?? 0;
  };
  if (!sorted.length) return null;
  const preferredVnd = at(0.5);
  return {
    preferredVnd,
    minVnd: Math.round(Math.min(at(0.2), preferredVnd * 0.6)),
    maxVnd: Math.round(Math.max(at(0.85), preferredVnd * 1.45)),
  };
};

export const tasteOf = (interests: IInterests): ITaste => {
  const categories = new Map<number, number>();
  const brands = new Map<string, number>();
  const scales = new Map<string, number>();
  const words = new Map<string, number>();
  const prices: { readonly priceVnd: number; readonly weight: number }[] = [];
  let known = 0;

  for (const kind of ['cart', 'wishlist', 'bought', 'viewed'] as const)
    for (const { brandName, scale, categoryId, priceVnd, weight, dwellMs, ageDays = 0 } of interests[kind]) {
      const sign = SIGNS[kind];
      const dwell = Math.min(MAX_DWELL_POINTS, (dwellMs ?? 0) / DWELL_MS_PER_POINT);
      const strength = (weight ?? sign.weight + dwell) * 0.5 ** (ageDays / sign.halfLifeDays);
      known += strength;
      if (categoryId !== null) add(categories, categoryId, strength);
      if (brandName) add(brands, normalized(brandName), strength);
      if (scale) add(scales, scale.trim(), strength);
      if (priceVnd) prices.push({ priceVnd, weight: strength });
    }
  for (const search of interests.searches) {
    const searched = wordsOf(search);
    if (searched.length) known += SEARCH_WEIGHT;
    for (const word of searched) add(words, word, SEARCH_WEIGHT);
  }

  const idsOf = (kind: 'bought' | 'viewed') => new Set(interests[kind].map(({ listingId }) => listingId));
  return {
    categories,
    brands,
    scales,
    words,
    boughtIds: idsOf('bought'),
    viewedIds: idsOf('viewed'),
    prices: priceBand(prices),
    isUnknown: known < KNOWN_FROM,
  };
};
