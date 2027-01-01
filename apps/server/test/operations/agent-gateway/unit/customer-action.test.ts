import { describe, expect, it } from 'vitest';
import {
  customerActionSchema,
  customerReadSchema,
  withoutNulls,
} from '#modules/operations/agent-gateway/application/assistant/customer-action.schema.js';
import {
  customerPath,
  productKeyOf,
  unknownPagesIn,
} from '#modules/operations/agent-gateway/domain/assistant/customer-path.js';

describe('the pages the assistant may open', () => {
  it.each([
    '/',
    '/shop?q=zaku&page=2',
    '/cua-hang?brand=Bandai',
    '/cart#checkout',
    '/shop/product/7',
    '/san-pham/mg-exia',
  ])('knows %s', (path) => {
    expect(customerPath(path)).toBe(path);
  });

  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/shop/../admin',
    '/admin',
    '/shop?next=https://evil.example',
    '/cart?q=1',
    '/contact#checkout',
    '/kit-compare',
    '/shop/product/0',
    `/shop?q=${'a'.repeat(600)}`,
  ])('refuses %s', (path) => {
    expect(customerPath(path)).toBeNull();
  });

  it('finds the product of a page', () => {
    expect(['/shop/product/7', '/san-pham/mg-exia', '/cart'].map(productKeyOf)).toEqual([7, 'mg-exia', null]);
  });
});

describe('what a model writes', () => {
  it('keeps only the fields of the action', () => {
    const action = { kind: 'cart_add', productId: 7, quantity: 2, code: null, price: 1, userId: 9 };
    expect(customerActionSchema.parse(withoutNulls(action))).toEqual({ kind: 'cart_add', productId: 7, quantity: 2 });
    const checkout = { kind: 'checkout', shipping: { city: 'Huế', note: null, totalVnd: 1 }, paid: true };
    expect(customerActionSchema.parse(withoutNulls(checkout))).toEqual({ kind: 'checkout', shipping: { city: 'Huế' } });
  });

  it.each([
    { kind: 'cart_add', productId: 7 },
    { kind: 'cart_add', productId: 7, quantity: 1000 },
    { kind: 'cart_add', productId: '7', quantity: 1 },
    { kind: 'review', productId: 7, rating: 6 },
    { kind: 'apply_coupon', code: ' ' },
    { kind: 'return_request', orderId: 1, returnItems: [] },
    { kind: 'return_request', orderId: 1, returnItems: [{ orderItemId: 1, quantity: 1, reason: 'bored' }] },
    { kind: 'pay' },
  ])('refuses %j', (action) => {
    expect(customerActionSchema.safeParse(action).success).toBe(false);
  });

  it('leaves out a filter that makes no sense', () => {
    const read = { kind: 'search_products', q: 'zaku', minPrice: -1, sort: 'cheap', page: 0, channel: 'x' };
    expect(customerReadSchema.parse(read)).toEqual({
      kind: 'search_products',
      q: 'zaku',
      page: 1,
      sort: 'best_selling',
    });
  });
});

describe('the addresses of an answer', () => {
  it('are pages of the shop, and other slashes are no address', () => {
    const text =
      'Xem [Đơn hàng](/order-history), /vi/services/pawn, /do-le/kiem-1 và/hoặc /uu-dai. Tỉ lệ 1/144, https://zalo.me/0373725104.';
    expect(unknownPagesIn(text)).toEqual([]);
    expect(unknownPagesIn('Chi tiết ở /services/cancellation và [đây](/chinh-sach).')).toEqual([
      '/services/cancellation',
      '/chinh-sach',
    ]);
  });
});
