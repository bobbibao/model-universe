import { describe, expect, it } from 'vitest';
import {
  bodyOfDraft,
  changedFields,
  draftOf,
  EMPTY_DRAFT,
  errorsOf,
  errorsOfNew,
} from '../src/features/products/utils/product-draft';
import { readProductQuery, requestOf } from '../src/features/products/utils/product-query';
import { product } from './catalog-fixtures';

describe('the form of a product', () => {
  it('asks for what every product needs', () => {
    expect(Object.keys(errorsOf(EMPTY_DRAFT))).toEqual(['name', 'brandName', 'sku', 'sellingPriceVnd']);
  });

  it('asks whether a new product is a Metal Build or a kit, and lets an older one stay unsorted', () => {
    expect(errorsOfNew(EMPTY_DRAFT)).toHaveProperty('modelKind');
    const older = draftOf(product({ modelKind: null }));
    expect(errorsOf(older)).toEqual({});
    expect(bodyOfDraft(older).modelKind).toBeNull();
  });

  it('wants the whole box or none of it', () => {
    const draft = { ...draftOf(product()), lengthCm: '30', widthCm: '201' };
    expect(Object.keys(errorsOf(draft))).toEqual(['widthCm', 'heightCm', 'weightGram']);
    expect(errorsOf(draftOf(product()))).toEqual({});
  });

  it('sends only what differs', () => {
    const draft = draftOf(product());
    const before = bodyOfDraft(draft);
    expect(changedFields(before, bodyOfDraft(draft))).toEqual({});
    expect(changedFields(before, bodyOfDraft({ ...draft, scale: ' ', receivedOn: '2026-12-05' }))).toEqual({
      scale: null,
      receivedAt: '2026-12-04T17:00:00.000Z',
    });
  });

  it('shows the day at the shop, not the day in UTC', () => {
    expect(draftOf(product({ receivedAt: '2026-12-01T18:00:00.000Z' })).receivedOn).toBe('2026-12-02');
  });
});

describe('the address of the product list', () => {
  it('leaves out what it does not know', () => {
    const query = readProductQuery(new URLSearchParams('state=x&sort=price&category=1.5&page=0&stock=0&q= mg '));
    expect(requestOf(query, 10)).toEqual({
      page: 1,
      perPage: 10,
      sort: 'createdAt',
      direction: 'desc',
      q: 'mg',
      stock: [0],
    });
  });
});
