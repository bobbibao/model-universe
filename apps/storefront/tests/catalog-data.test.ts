import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  findPublicCategory,
  getPublicProduct,
  isIndexableCategory,
  listAllProducts,
  listFeaturedProducts,
  listProducts,
} from '@/features/catalog/utils/data';
import { seoConditionOf, toProductCardData } from '@/features/catalog/utils/product-card';
import { CATEGORIES, ON_SALE, productOf, RX_78, RX_78_USED, stubShopApi, stubShopApiFailure } from './fake-shop-api';

let askedFor: () => string[];
beforeEach(() => {
  ({ askedFor } = stubShopApi());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the catalog over the API', () => {
  it('repeats a filter with several values', async () => {
    await listProducts({ scale: ['1/100', '1/144'], isInStock: 'true' });
    expect(askedFor()).toEqual(['products?scale=1%2F100&scale=1%2F144&isInStock=true']);
  });

  it('fills the featured kits with best sellers, none twice', async () => {
    expect((await listFeaturedProducts()).map(({ id }) => id)).toEqual([RX_78.id, RX_78_USED.id, ON_SALE.id]);
  });

  it('tells a product the shop does not sell from a failure', async () => {
    expect(await getPublicProduct('unknown')).toBeNull();
    stubShopApiFailure();
    await expect(getPublicProduct('mg-rx-78-2-new')).rejects.toThrow('503');
    await expect(findPublicCategory('mo-hinh-gunpla')).rejects.toThrow('503');
  });

  it('finds nothing for a filter the API refuses', async () => {
    stubShopApiFailure(400);
    expect(await listProducts({ conditionNodeId: 999_999, perPage: 12 })).toMatchObject({ items: [], total: 0 });
  });

  it('keeps empty and internal categories out of the index', () => {
    expect(CATEGORIES.filter(isIndexableCategory).map(({ slug }) => slug)).toEqual(['mo-hinh-gunpla']);
  });

  it('fetches catalog pages after the first concurrently in listAllProducts', async () => {
    const requestedPages: number[] = [];
    let releasePage2: (() => void) | undefined;
    const page2Gate = new Promise<void>((resolve) => {
      releasePage2 = resolve;
    });

    vi.stubGlobal('fetch', (request: Request) => {
      const page = Number(new URL(request.url).searchParams.get('page') ?? 1);
      requestedPages.push(page);
      const body = { items: [productOf({ id: page })], page, perPage: 100, total: 250 };
      if (page === 2) return page2Gate.then(() => Response.json(body));
      return Promise.resolve(Response.json(body));
    });

    const pending = listAllProducts();
    await vi.waitFor(() => {
      expect(requestedPages).toEqual([1, 2, 3]);
    });
    releasePage2?.();
    expect((await pending).map(({ id }) => id)).toEqual([1, 2, 3]);
  });
});

describe('a product card', () => {
  it('shows the list price only beside a lower price', () => {
    expect(toProductCardData(ON_SALE)).toMatchObject({
      listPriceVnd: 1_000_000,
      salePriceVnd: 800_000,
      discountPercent: 20,
    });
    expect(toProductCardData(RX_78)).toMatchObject({
      ...{ listPriceVnd: 1_000_000, salePriceVnd: 1_000_000, conditionBadge: 'New' },
    });
    expect(toProductCardData(RX_78_USED)).toMatchObject({ conditionBadge: '2hand / 90%', stock: 0 });
  });

  it('calls a unit with faults or missing parts damaged for search engines', () => {
    expect(seoConditionOf(RX_78)).toBe('new');
    expect(seoConditionOf(RX_78_USED)).toBe('incomplete');
    expect(seoConditionOf(productOf({ id: 1, defects: ['Loose joint'], missingAccessories: ['Shield'] }))).toBe(
      'defective',
    );
  });
});
