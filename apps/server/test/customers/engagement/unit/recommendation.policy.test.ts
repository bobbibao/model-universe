import { DEFAULT_RECOMMENDATION_SETTINGS } from '@mu/domain';
import { describe, expect, it } from 'vitest';
import type { IProductCard } from '#modules/catalog/products/index.js';
import {
  type ICandidate,
  type IRecommendationContext,
  recommend,
  recommendFor,
} from '#modules/customers/engagement/policies/recommendation.policy.js';
import { type IInterests, tasteOf } from '#modules/customers/engagement/policies/taste.policy.js';

const NOTHING: IInterests = { cart: [], wishlist: [], bought: [], viewed: [], searches: [] };
const category = (id: number) => ({ id, name: `C${id}`, slug: `c-${id}` });

const candidate = (
  id: number,
  product: Partial<IProductCard> = {},
  rest: Partial<Omit<ICandidate, 'product'>> = {},
): ICandidate => {
  const card: IProductCard = {
    id,
    uuid: `uuid-${id}`,
    slug: `p-${id}`,
    name: `Gundam Astray Frame #${id}`,
    brandName: 'Bandai',
    scale: '1/100',
    modelCode: `MBF-P0${id}`,
    modelFamilyId: null,
    category: category(10),
    partnerId: null,
    itemType: 'new',
    conditionNodeIds: [],
    conditionLabels: [],
    conditionPercent: null,
    assemblyState: 'unassembled',
    imageUrl: '/a.webp',
    isFeatured: false,
    isListPriceVerified: true,
    listPriceVnd: 1_200_000,
    salePriceVnd: 1_200_000,
    discountPercent: 0,
    discountEndsAt: null,
    saleEventId: null,
    updatedAt: new Date('2026-12-01T00:00:00Z'),
    rating: 4.8,
    reviewCount: 6,
    salesChannel: 'web',
    sold: 5,
    stock: 3,
    ...product,
  };
  return { listingId: id, product: card, priceVnd: card.salePriceVnd, stock: 3, hasPreowned: false, ...rest };
};

const context = (changes: Partial<IRecommendationContext> = {}): IRecommendationContext => ({
  source: null,
  inCart: [],
  excludedIds: new Set(),
  cartSubtotalVnd: 0,
  freeShipping: [
    { code: 'FREESHIP10', minOrderVnd: 500_000, maxShippingVnd: 10_000 },
    { code: 'SALE30', minOrderVnd: 2_000_000, maxShippingVnd: 30_000 },
  ],
  categoryId: null,
  search: null,
  maxPriceVnd: null,
  taste: tasteOf(NOTHING),
  boughtWith: new Map(),
  viewedWith: new Map(),
  trends: new Map(),
  settings: DEFAULT_RECOMMENDATION_SETTINGS,
  limit: 8,
  ...changes,
});
const idsOf = (items: readonly { readonly product: { readonly id: number } }[]) =>
  items.map(({ product }) => product.id);

describe('the taste of a customer', () => {
  const interest = { listingId: 1, brandName: 'Bandai', scale: '1/100', categoryId: 10, priceVnd: 1_100_000 };
  const other = { listingId: 2, brandName: 'Motor Nuclear', scale: '1/72', categoryId: 20, priceVnd: 1_500_000 };

  it('counts what is recent, bought and looked at longer for more', () => {
    const taste = tasteOf({
      ...NOTHING,
      bought: [{ ...other, ageDays: 2 }],
      viewed: [
        { ...other, dwellMs: 95_000 },
        { ...interest, ageDays: 20 },
      ],
      searches: ['Motor Nuclear Bai Qi 1/72'],
    });
    expect(taste.isUnknown).toBe(false);
    expect(taste.boughtIds).toEqual(new Set([2]));
    expect(taste.viewedIds).toEqual(new Set([1, 2]));
    expect(taste.brands.get('motor nuclear')).toBeGreaterThan(taste.brands.get('bandai')!);
    expect(taste.scales.get('1/72')).toBeGreaterThan(taste.scales.get('1/100')!);
    expect([...taste.words.keys()]).toEqual(expect.arrayContaining(['motor', 'nuclear', 'bai', '1/72']));
    expect(taste.prices).toEqual({ minVnd: 900_000, preferredVnd: 1_500_000, maxVnd: 2_175_000 });
  });

  it('halves a sign after its time and says nothing without one', () => {
    const now = tasteOf({ ...NOTHING, cart: [interest] }).brands.get('bandai')!;
    const later = tasteOf({ ...NOTHING, cart: [{ ...interest, ageDays: 7 }] }).brands.get('bandai')!;
    expect(later).toBeCloseTo(now / 2);
    expect(tasteOf(NOTHING)).toMatchObject({ isUnknown: true, prices: null });
  });
});

describe('recommendations', () => {
  it('leave out the open product, what is sold out, what is in the cart and other entries of the same model', () => {
    const source = candidate(1, { modelCode: 'RX-78-2' });
    const all = [
      source,
      candidate(2, { modelCode: 'RX-78-2' }),
      candidate(3, {}, { stock: 0 }),
      candidate(4, { modelCode: 'ZGMF-X10A' }),
      candidate(6, { modelCode: 'ASW-G-08' }),
      candidate(7, { modelCode: 'ASW-G-08' }),
    ];
    expect(idsOf(recommend(all, 'similar', context({ source, excludedIds: new Set([4]) })))).toEqual([6]);
  });

  it('show first what was really bought together, then what was looked at together', () => {
    const all = [
      candidate(4),
      candidate(3, { brandName: 'Good Smile', scale: 'NON', category: category(98) }),
      candidate(2, { brandName: 'Kotobukiya', scale: '1/144', category: category(99) }),
    ];
    const items = recommend(
      all,
      'bought_together',
      context({ source: candidate(1), boughtWith: new Map([[2, 4]]), viewedWith: new Map([[3, 6]]) }),
    );
    expect(items.slice(0, 2).map(({ product, reason }) => [product.id, reason])).toEqual([
      [2, 'bought_together'],
      [3, 'viewed_together'],
    ]);
  });

  it('offer something cheaper, or the same as pre-owned', () => {
    const price = (vnd: number) => ({ listPriceVnd: vnd, salePriceVnd: vnd });
    const items = recommend(
      [
        candidate(2, price(2_800_000)),
        candidate(3, price(1_400_000)),
        candidate(5, price(1_900_000)),
        candidate(
          4,
          { listPriceVnd: 2_000_000, salePriceVnd: 1_350_000, itemType: 'preowned' },
          { hasPreowned: true, stock: 1 },
        ),
      ],
      'budget_alternative',
      context({ source: candidate(1, price(2_000_000)) }),
    );
    expect(idsOf(items)).toEqual([4, 3]);
    expect(items[0]).toMatchObject({ reason: 'preowned_deal', hasPreownedOption: true, savingVnd: 650_000 });
    expect(items[1]).toMatchObject({ reason: 'budget_friendly', savingVnd: 600_000 });
  });

  it.each([
    [200_000, 300_000],
    [500_000, 1_500_000],
    [2_000_000, null],
  ])('fill a cart of %i up to the next free delivery', (cartSubtotalVnd, gapVnd) => {
    const items = recommend(
      [
        candidate(3, { listPriceVnd: 4_500_000, salePriceVnd: 4_500_000 }),
        candidate(2, { listPriceVnd: (gapVnd ?? 300_000) + 50_000, salePriceVnd: (gapVnd ?? 300_000) + 50_000 }),
      ],
      'cart_addon',
      context({ cartSubtotalVnd }),
    );
    const filler = items.find(({ product }) => product.id === 2);
    expect(filler?.freeShippingGapVnd).toBe(gapVnd);
    expect(filler?.reason === 'freeship_completer').toBe(gapVnd !== null);
    if (gapVnd !== null) expect(idsOf(items)[0]).toBe(2);
  });

  it('mix brands and scales, and take more of one only when nothing else is left', () => {
    const all = [
      candidate(2, { sold: 50 }),
      candidate(3, { sold: 40 }),
      candidate(4, { sold: 30 }),
      candidate(5, { brandName: 'Motor Nuclear', scale: '1/72', sold: 25 }),
    ];
    expect(idsOf(recommend(all, 'trending', context({ limit: 3 })))).toEqual([2, 3, 5]);
    expect(idsOf(recommend(all, 'trending', context({ limit: 4 })))).toEqual([2, 3, 5, 4]);
  });

  it('group by place and leave out an empty group', () => {
    expect(recommendFor('home', [], context())).toEqual([]);
    expect(recommendFor('home', [candidate(1)], context()).map(({ strategy }) => strategy)).toEqual([
      'for_you',
      'trending',
      'budget_alternative',
      'bought_together',
    ]);
  });
});
