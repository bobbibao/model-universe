import { describe, expect, it } from 'vitest';
import {
  catalogAddress,
  catalogQueryString,
  parseCatalogSearch,
  toProductListQuery,
} from '@/features/catalog/utils/search';

describe('the filters in the address', () => {
  it('are read, asked for and written back', () => {
    const address = {
      q: ' sazabi ',
      brand: ['Bandai', 'Bandai', 'Moshow'],
      scale: '1/100',
      condition: 'preowned',
      conditionNodeIds: ['4', 'x'],
      assemblyState: ['painted', 'unknown'],
      minPrice: '100000',
      maxPrice: '500000',
      inStock: 'true',
      channel: 'outlet',
      sort: 'price_asc',
      page: '2',
    };
    const search = parseCatalogSearch(address, 'mo-hinh-gunpla');
    expect(toProductListQuery(search)).toEqual({
      page: 2,
      perPage: 12,
      sort: 'price_asc',
      q: 'sazabi',
      category: 'mo-hinh-gunpla',
      brandName: ['Bandai', 'Moshow'],
      scale: ['1/100'],
      conditionType: ['preowned'],
      conditionNodeId: [4],
      assemblyState: ['painted'],
      minListPriceVnd: 100_000,
      maxListPriceVnd: 500_000,
      isInStock: 'true',
      salesChannel: 'outlet',
    });
    expect(catalogQueryString(search)).toBe(
      'q=sazabi&brand=Bandai&brand=Moshow&scale=1%2F100&condition=preowned&conditionNodeIds=4&assemblyState=painted' +
        '&minPrice=100000&maxPrice=500000&inStock=true&channel=outlet&sort=price_asc&page=2',
    );
    expect(catalogAddress({ ...parseCatalogSearch({ q: 'a' }, 'mo-hinh-gunpla') })).toBe(
      '/cua-hang/mo-hinh-gunpla?q=a',
    );
  });

  it('leave out what nobody can choose', () => {
    const search = parseCatalogSearch({ sort: 'cost', page: '-1', minPrice: '1.5', maxPrice: 'x', inStock: 'yes' });
    expect(toProductListQuery(search)).toEqual({
      page: 1,
      perPage: 12,
      sort: 'newest',
      brandName: [],
      scale: [],
      conditionType: [],
      conditionNodeId: [],
      assemblyState: [],
    });
    expect(catalogQueryString(search)).toBe('');
  });

  it('never ask for a highest price below the lowest', () => {
    expect(parseCatalogSearch({ minPrice: '500', maxPrice: '100' })).toMatchObject({ minPrice: 500, maxPrice: 500 });
  });
});
