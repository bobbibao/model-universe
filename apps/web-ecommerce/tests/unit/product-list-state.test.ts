import { listQuery, readListState } from '../../src/core/client/features/product-management/productListState';

describe('admin product list address', () => {
  it('keeps the plain list at the plain address', () => {
    expect(listQuery(readListState(''))).toBe('');
  });
  it('returns to the same search, filters, sorting and page', () => {
    const state = {
      search: 'mô hình & 2hand',
      status: ['active', 'featured'],
      stock: ['0', '3'],
      page: 4,
      sort: { key: 'price', direction: 'asc' as const },
    };
    expect(readListState(listQuery(state))).toEqual(state);
  });
  it('ignores values nobody could have chosen', () => {
    expect(readListState('?page=-2&stock=many&direction=up')).toEqual(readListState(''));
  });
});
