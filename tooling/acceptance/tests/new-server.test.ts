import { describe, expect, it } from 'vitest';
import { newServerRequest } from '../src/recording/new-server-requests.ts';
import { newServerRoute } from '../src/recording/new-server-routes.ts';
import { compareWithNewServer } from '../src/recording/new-server.ts';
import { type IStep } from '../src/recording/step.interface.ts';

const step = (request: string, status: number, response: unknown): IStep => ({
  request,
  status,
  headers: {},
  response,
});
const todaysError = (statusCode: number, errorCode?: string) => ({
  statusCode,
  toastType: 'error',
  userMessages: ['Không được.'],
  userValidationMessages: [],
  ...(errorCode && { errorCode }),
});
const compare = (recorded: IStep, status: number, response: unknown) =>
  compareWithNewServer(recorded, { ...recorded, status, response });

describe('requests to the new server', () => {
  it.each([
    ['GET', '/api/orders/12?per_page=1', 'GET /api/v1/orders/12?perPage=1'],
    ['GET', '/api/orders/12/payment-status', 'GET /api/v1/orders/12/payment'],
    ['POST', '/api/admin/orders/12/prepayment', 'POST /api/v1/admin/orders/12/prepayments'],
    ['POST', '/api/admin/pricing/calculate', 'GET /api/v1/admin/coupons/calculator'],
    ['GET', '/api/products?brand=A&minPrice=5', 'GET /api/v1/products?brandName=A&minListPriceVnd=5'],
    ['GET', '/api/admin/coupons?q=A', 'GET /api/v1/admin/coupons?search=A'],
    ['POST', '/api/agent/v1/tasks', 'POST /api/agent/v1/tasks'],
    ['POST', '/api/payments/payos/webhook', 'POST /api/payments/payos/webhook'],
  ] as const)('%s %s is %s', (method, path, expected) => {
    const route = newServerRoute(method, path);
    expect(`${route.method} ${route.path}`).toBe(expected);
  });

  it('name the order of a waybill, or one that does not exist', () => {
    const cancel = '/api/admin/orders/shipments/5/cancel';
    expect(newServerRoute('POST', cancel, { orderId: 12 }).path).toBe('/api/v1/admin/orders/12/shipments/5/cancel');
    expect(newServerRoute('POST', cancel).path).toBe('/api/v1/admin/orders/999999999/shipments/5/cancel');
  });

  it('carry a key with every change, the one of the body first', () => {
    const { headers } = newServerRequest('POST', '/api/orders/12/cancel', { body: { requestKey: 'cancel-12' } });
    expect(headers).toEqual({ 'Idempotency-Key': 'cancel-12' });
    expect(newServerRequest('POST', '/api/orders/12/cancel', {}).headers).toHaveProperty('Idempotency-Key');
    expect(newServerRequest('GET', '/api/orders', {}).headers).toBeUndefined();
  });
});

describe('answers of the new server', () => {
  it('are compared in every value both servers name', () => {
    const wrapped = { data: { totalVnd: 5000 }, statusCode: 200, userMessages: ['Xong.'], userValidationMessages: [] };
    const recorded = step('customer POST /api/orders', 200, wrapped);
    expect(compare(recorded, 201, { totalVnd: 5000, extra: true })).toEqual([]);
    expect(compare(recorded, 201, { totalVnd: 5001 })).toEqual(['totalVnd: expected 5000, got 5001']);
    expect(compare(recorded, 201, { extra: true })).toEqual(['the two answers have no value in common']);
    expect(compare(recorded, 409, { error: 'Refused.', code: 'conflict' })).not.toEqual([]);
  });

  it('are found inside the name of a record', () => {
    const recorded = step('customer GET /api/users/me', 200, { data: { email: 'a@b.example' } });
    expect(compare(recorded, 200, { user: { email: 'a@b.example' } })).toEqual([]);
    expect(compare(recorded, 200, { user: { email: 'c@d.example' } })).toHaveLength(1);
  });

  it('list a page as items; one that is not a page misses nothing', () => {
    const pagination = {
      page: 1,
      per_page: 5,
      total: 2,
      total_pages: 1,
      has_next_page: false,
      has_previous_page: false,
    };
    const recorded = step('admin GET /api/admin/coupons', 200, {
      payload: { data: [{ code: 'A' }, { code: 'B' }], pagination },
    });
    const items = [{ code: 'A' }, { code: 'B' }];
    expect(compare(recorded, 200, { items, page: 1, perPage: 10, total: 2 })).toEqual([]);
    expect(compare(recorded, 200, { items, page: 1, perPage: 10, total: 3 })).toHaveLength(1);
    expect(compare(recorded, 200, { items: items.toReversed(), page: 1, perPage: 10, total: 2 })).toHaveLength(2);
    expect(compare(recorded, 200, items.slice(1))).not.toEqual([]);
  });

  it('give money as whole numbers in fields that say VND', () => {
    const recorded = step('admin GET /api/admin/commerce/money-operations', 200, [{ amountVnd: '1582000', total: 5 }]);
    expect(compare(recorded, 200, [{ amountVnd: 1_582_000, totalVnd: 5 }])).toEqual([]);
    expect(compare(recorded, 200, [{ amountVnd: 1_582_001, totalVnd: 5 }])).toHaveLength(1);
    expect(compare(recorded, 200, [{ amountVnd: 1_582_000, totalVnd: 6 }])).toHaveLength(1);
  });

  it('refuse with the same status, and the same reason where today has one', () => {
    const recorded = step('customer POST /api/checkout/sessions', 409, todaysError(409, 'PRICE_CHANGED'));
    const answer = { error: 'The price has changed.', code: 'conflict', reason: 'PRICE_CHANGED' };
    expect(compare(recorded, 409, answer)).toEqual([]);
    expect(compare(recorded, 400, { ...answer, code: 'invalid_request' })).toHaveLength(2);
    expect(compare(recorded, 409, { ...answer, reason: 'OUT_OF_STOCK' })).toHaveLength(1);

    const unnamed = step('customer POST /api/checkout/sessions', 409, todaysError(409));
    expect(compare(unnamed, 409, answer)).toEqual([]);
  });

  it('keep the codes and the reasons of the agent API', () => {
    const error = { error: 'no approval grant', code: 'approval_required', reason: 'ask' };
    const recorded = step('guest POST /api/agent/v1/pricing/discounts', 403, error);
    expect(compare(recorded, 403, { ...error, error: 'No grant.' })).toEqual([]);
    expect(compare(recorded, 403, { ...error, reason: 'expired' })).toHaveLength(1);

    const done = step('guest POST /api/agent/v1/tasks', 201, { ref: 'agent-action-3', detail: 'task' });
    expect(compare(done, 201, { ref: 'agent-action-9', detail: 'task' })).toEqual([]);
    expect(compare(done, 201, { ref: 'agent-action-9', detail: 'task', extra: 1 })).toHaveLength(1);
  });

  it('may tell the news of one moment in any order', () => {
    const news = [
      { kind: 'order_confirmed', details: { orderCode: 'MU<id>' } },
      { kind: 'loyalty_earned', details: {} },
    ];
    const recorded = step('customer GET /api/notifications', 200, { count: 2, rows: news });
    expect(compare(recorded, 200, { items: news.toReversed(), total: 2 })).toEqual([]);
    expect(compare(recorded, 200, { items: [news[0], news[0]], total: 2 })).not.toEqual([]);
  });
});

describe('intended differences', () => {
  it('end when the route is built', () => {
    const recorded = step('admin GET /api/admin/analytics/report', 200, { data: { days: 30 } });
    expect(compare(recorded, 404, { error: 'Cannot GET it.', code: 'not_found' })).toEqual([]);
    expect(compare(recorded, 200, { days: 30 })).not.toEqual([]);
  });

  it("never tell anything about someone else's order", () => {
    const recorded = step('customer POST /api/orders/<id>/refund-request', 403, todaysError(403, 'FORBIDDEN'));
    expect(compare(recorded, 404, { error: 'Not found.', code: 'not_found' })).toEqual([]);
    expect(compare(recorded, 403, { error: 'Not permitted.', code: 'forbidden' })).toHaveLength(2);
  });

  it("leave the owner's own refusals as they are", () => {
    const recorded = step('stranger POST /api/orders/<id>/refund-request', 409, todaysError(409));
    expect(compare(recorded, 409, { error: 'Too much.', code: 'conflict' })).toEqual([]);
  });

  it.each(['reservations', 'reservations/expired', 'product-conditions', 'product-condition-tree'])(
    'let employees read %s',
    (path) => {
      const read = step(`staff GET /api/admin/${path}`, 403, todaysError(403));
      expect(compare(read, 200, { items: [] })).toEqual([]);
    },
  );

  describe('in the price of a used unit', () => {
    const unit = { itemTypeKey: 'preowned', modelFamilyId: null, productId: 7, salePriceVnd: 900_000 };
    const withPrice = (salePriceVnd: number | null, changed: object = {}) => ({ ...unit, ...changed, salePriceVnd });

    it.each([
      ['customer POST /api/buyback/estimate', 200, (price: object) => ({ conditionCase: price })],
      ['customer POST /api/product-condition-tree/match', 200, (price: object) => price],
      ['customer POST /api/buyback', 201, (price: object) => ({ data: { conditionCase: price } })],
      ['customer POST /api/pawn', 201, (price: object) => ({ data: { conditionCase: price } })],
    ])('are meant without a model: %s', (request, status, answer) => {
      const recorded = step(request, status, answer(unit));
      expect(compare(recorded, status, answer(withPrice(600_000)))).toEqual([]);
      expect(compare(recorded, 409, { error: 'Refused.', code: 'conflict' })).not.toEqual([]);
    });

    it.each([
      ['a new unit', { itemTypeKey: 'new' }],
      ['a unit of a known model', { modelFamilyId: 3 }],
    ])('are findings for %s', (_unit, changed) => {
      const recorded = step('customer POST /api/buyback/estimate', 200, { conditionCase: { ...unit, ...changed } });
      expect(compare(recorded, 200, { conditionCase: withPrice(600_000, changed) })).toHaveLength(1);
    });
  });

  it('let employees change nothing there', () => {
    const write = step('staff POST /api/admin/reservations/<id>/payment', 403, todaysError(403));
    expect(compare(write, 200, {})).not.toEqual([]);
  });
});
