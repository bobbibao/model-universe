import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  CustomerStatisticsDto,
  PlacedOrdersDto,
  ProductStatisticsDto,
} from '#modules/operations/reporting/dto/statistics.dto.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

// 23:30 on Sunday the 25th in Vietnam, still the afternoon in UTC.
const LATE_SUNDAY = '2026-10-25T23:30:00+07:00';
const BEFORE = '2026-08-10T12:00:00+07:00';
const OCTOBER = 'from=2026-10-01&to=2026-10-31';

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let kit: number;
let soldOut: number;
const get = (path: string, role: 'ADMIN' | 'STAFF' = 'ADMIN') =>
  request(app.getHttpServer())
    .get(`/api/v1/admin/reports/${path}?${OCTOBER}`)
    .set(signedInAs({ userId: 9, role }));
const report = async <T>(path: string): Promise<T> => {
  const { status, body } = await get(path);
  expect(status, JSON.stringify(body)).toBe(200);
  return body as T;
};
const add = (table: string, columns: Readonly<Record<string, unknown>>) =>
  insertRow(sequelize, table, { created_at: LATE_SUNDAY, updated_at: LATE_SUNDAY, ...columns });
const event = (sessionKey: string, type: string, columns: Readonly<Record<string, unknown>> = {}) =>
  add('engagement.recommendation_event', { session_key: sessionKey, event_type: type, ...columns });

beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, role, created_at, updated_at)
     SELECT id, id || '@test.example', '-', 'Bảo', 'Lê', CASE WHEN id = 9 THEN 'ADMIN' ELSE 'USER' END, day, day
       FROM (VALUES (1, timestamptz '${BEFORE}'), (2, '${LATE_SUNDAY}'), (3, '${BEFORE}'), (9, '${BEFORE}')) AS row (id, day)`,
  );
  kit = await addProduct(sequelize, { name: 'Sazabi', created_at: BEFORE });
  soldOut = await addProduct(sequelize, { name: 'Zaku II', stock: 0, created_at: BEFORE });

  await addOrder(sequelize, [kit], { created_at: BEFORE, status: 'DELIVERED', delivered_at: BEFORE });
  // 2,000,000 of goods with 200,000 off: each line carries half.
  await addOrder(sequelize, [kit, soldOut], {
    ...{ created_at: LATE_SUNDAY, status: 'DELIVERED', city: 'Thành phố Hồ Chí Minh', utm_source: 'Facebook' },
    ...{ delivered_at: '2026-10-28T23:30:00+07:00', confirmed_at: '2026-10-26T01:30:00+07:00' },
    ...{ subtotal_vnd: 2_000_000, discount_vnd: 200_000, total_vnd: 1_800_000, coupon_code: 'M1026-12' },
    benefit_snapshot: JSON.stringify({
      voucher: { source: 'member', discountVnd: 150_000 },
      rank: { discountVnd: 20_000 },
    }),
  });
  await addOrder(sequelize, [kit], { user_id: 2, created_at: LATE_SUNDAY, city: 'Hà Nội' });
  await addOrder(sequelize, [kit], { created_at: LATE_SUNDAY, status: 'CANCELLED', cancel_reason: 'CHANGED_MIND' });
  // The next moment after the period.
  await addOrder(sequelize, [kit], { created_at: '2026-11-01T00:00:00+07:00' });

  await event('visit-1', 'product_view', { product_id: kit, user_id: 3 });
  await event('visit-1', 'add_to_cart', { product_id: kit, user_id: 3, strategy: 'similar' });
  await event('visit-2', 'product_view', { product_id: soldOut });
  await event('visit-2', 'search', { search_query: ' Sazabi ' });
  await event('visit-3', 'rec_impression', { product_id: kit });

  const checkout = { payload: JSON.stringify({ items: [{ productId: kit, quantity: 1 }] }), payment_plan: 'full' };
  const amounts = { total_vnd: 1_000_000, upfront_due_vnd: 1_000_000, deposit_amount_vnd: 0, paid_vnd: 0 };
  for (const [index, [userId, status]] of (
    [
      [3, 'EXPIRED'],
      [3, 'CANCELLED'],
      [2, 'COMPLETED'],
    ] as const
  ).entries())
    await add('checkout.checkout_session', {
      ...{ ...checkout, ...amounts, user_id: userId, status, request_key: `checkout-${index}` },
      ...{ expires_at: LATE_SUNDAY, created_at: `2026-10-2${index}T12:00:00+07:00` },
    });
});
afterAll(() => app.close());

it('is not for staff', async () => {
  for (const path of ['placed-orders', 'products', 'customers']) expect((await get(path, 'STAFF')).status).toBe(403);
});

describe('the orders placed in a period', () => {
  let answer: PlacedOrdersDto;
  beforeAll(async () => {
    answer = await report<PlacedOrdersDto>('placed-orders');
  });

  it('count until they are cancelled', () => {
    expect(answer.current).toMatchObject({
      ...{ netSalesVnd: 2_800_000, grossSalesVnd: 3_000_000, discountVnd: 200_000, orders: 2, units: 3 },
      ...{ aovVnd: 1_400_000, createdOrders: 3, cancelledOrders: 1, buyers: 2, returningBuyers: 1 },
      ...{ deliveredOrders: 1, deliveredUnits: 2, deliveredSalesVnd: 1_800_000, newCustomers: 1 },
      ...{ visitors: 2, productViews: 2, reviews: 0, ratingAverage: null },
    });
    expect(answer.previous).toMatchObject({ orders: 0, aovVnd: null, visitors: 0 });
  });

  it('lie on the day of Vietnam', () => {
    expect(answer.series).toHaveLength(31);
    expect(answer.series.find(({ key }) => key === '2026-10-25')).toEqual({
      ...{ key: '2026-10-25', netSalesVnd: 2_800_000, orders: 2, units: 3, cancelledOrders: 1, buyers: 2 },
      ...{ newCustomers: 1, visitors: 2, productViews: 2, cartAdds: 1 },
      ...{ grossSalesVnd: 3_000_000, discountVnd: 200_000, shippingDiscountVnd: 0 },
    });
    expect(answer.series.reduce((sum, { orders }) => sum + orders, 0)).toBe(2);
    expect(answer.hours).toEqual([{ weekday: 6, hour: 23, orders: 2, units: 3, netSalesVnd: 2_800_000 }]);
  });

  it('come after visits, carts and checkouts', () => {
    expect(answer.funnel).toEqual({
      ...{ visitors: 2, productViewers: 2, cartSessions: 1, checkouts: 2, orders: 2, deliveredOrders: 1 },
    });
    expect(answer.searches).toEqual([{ query: 'sazabi', count: 1 }]);
  });

  it('show their discounts and how they were handled', () => {
    expect(answer.promotions).toEqual({
      ...{ memberVnd: 150_000, voucherVnd: 0, rankVnd: 20_000, unclassifiedVnd: 30_000, shippingVnd: 0 },
      codes: [{ code: null, orders: 1, discountVnd: 150_000 }],
      withDiscount: { orders: 1, units: 2, netSalesVnd: 1_800_000 },
      withoutDiscount: { orders: 1, units: 1, netSalesVnd: 1_000_000 },
    });
    expect(answer.orderValues).toEqual([{ from: 1_000_000, to: 2_000_000, count: 2, amountVnd: 2_800_000 }]);
    expect(answer.orderSizes.map(({ from, count }) => [from, count])).toEqual([
      [1, 1],
      [2, 1],
    ]);
    const { operations } = answer;
    expect(operations.sources.map(({ label }) => label)).toEqual(['direct', 'facebook']);
    expect(operations.cancelReasons).toEqual([{ label: 'CHANGED_MIND', count: 1, amountVnd: 1_000_000 }]);
    expect(operations).toMatchObject({ confirmHoursAverage: 2, deliveryDaysAverage: 3 });
    expect(operations.confirmHours).toMatchObject([{ from: 1, to: 4, count: 1 }]);
    expect(operations.deliveryDays).toMatchObject([{ from: 2, to: 4, count: 1 }]);
  });
});

it('tells what sells and what to buy in again', async () => {
  const answer = await report<ProductStatisticsDto>('products');
  expect(answer.bestSellers).toMatchObject([
    { productId: kit, units: 2, netSalesVnd: 1_900_000, costVnd: 1_000_000, views: 1, cartAdds: 1 },
    { productId: soldOut, units: 1, netSalesVnd: 900_000 },
  ]);
  expect(answer.toRestock.map(({ productId }) => productId)).toEqual([soldOut]);
  expect(answer.profit).toEqual({
    ...{ netSalesVnd: 2_800_000, costVnd: 1_500_000, grossProfitVnd: 1_300_000, coveredUnits: 3, units: 3 },
  });
  expect(answer.brands).toEqual([{ label: 'Bandai', count: 3, amountVnd: 2_800_000 }]);
  expect(answer.priceBands).toEqual([{ from: 1_000_000, to: 2_000_000, count: 3, amountVnd: 2_800_000 }]);
  expect(answer.recommendations).toEqual({ impressions: 1, clicks: 0, cartAdds: 1 });
  expect(answer.stock).toMatchObject({ units: 5, valueAtCostVnd: 2_500_000 });
});

it('knows every customer and the checkouts they left', async () => {
  const answer = await report<CustomerStatisticsDto>('customers');
  const byId = new Map(answer.customers.map((customer) => [customer.userId, customer]));
  expect([...byId.keys()].toSorted()).toEqual([1, 2, 3]);
  expect(byId.get(1)).toMatchObject({
    ...{ name: 'Lê Bảo', segment: 'active', orders: 2, spentVnd: 2_800_000, periodOrders: 1, cancelledOrders: 1 },
    ...{ province: 'Hồ Chí Minh', firstSource: 'direct', tier: 'MEMBER', signup: 'email' },
  });
  expect(byId.get(2)).toMatchObject({ segment: 'new', orders: 1, province: 'Hà Nội' });
  expect(byId.get(3)).toMatchObject({
    ...{ segment: 'browsing', orders: 0, firstOrderAt: null, visits: 1, productViews: 1, cartAdds: 1 },
    interests: ['Sazabi'],
  });
  expect(answer.cohorts).toEqual([
    { month: '2026-10', accounts: 1, buyers: 1, repeatBuyers: 0, spentVnd: 1_000_000 },
    { month: '2026-08', accounts: 2, buyers: 1, repeatBuyers: 1, spentVnd: 2_800_000 },
  ]);
  expect(answer.provinces.map(({ name }) => name).toSorted()).toEqual(['Hà Nội', 'Hồ Chí Minh']);
  expect(answer.checkouts).toMatchObject({ started: 2, completed: 1 });
  expect(answer.checkouts.abandoned).toEqual([
    {
      ...{ userId: 3, name: 'Lê Bảo', items: ['Sazabi'], totalVnd: 1_000_000 },
      createdAt: '2026-10-21T05:00:00.000Z',
    },
  ]);
});
