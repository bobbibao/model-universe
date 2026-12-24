import { describe, expect, it } from 'vitest';
import { differences } from '../src/recording/differences.ts';
import { answerOfNewServer, expectedOfNewServer, newServerPath } from '../src/recording/new-server.ts';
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
const compare = (recorded: IStep, status: number, response: unknown) => {
  const expected = expectedOfNewServer(recorded);
  return differences(expected, answerOfNewServer({ ...recorded, status, response }, expected));
};

describe('paths of the new server', () => {
  it.each([
    ['GET', '/api/orders/12?per_page=1', '/api/v1/orders/12?per_page=1'],
    ['GET', '/api/orders/12/payment-status', '/api/v1/orders/12/payment'],
    ['POST', '/api/admin/orders/12/prepayment', '/api/v1/admin/orders/12/prepayments'],
    ['POST', '/api/admin/shipping/superai/webhook', '/api/v1/admin/shipping/superai/webhook'],
  ] as const)('%s %s is %s', (method, path, expected) => {
    expect(newServerPath(method, path)).toBe(expected);
  });

  it.each([
    '/api/payments/payos/webhook',
    '/api/payments/bank/confirmation',
    '/api/shipping/superai/webhook',
    '/api/agent/v1/tasks',
  ])('%s stays, because others call it', (path) => {
    expect(newServerPath('POST', path)).toBe(path);
  });
});

describe('answers of the new server', () => {
  it('are compared without the wrapping of either server', () => {
    const wrapped = { data: { totalVnd: 5000 }, statusCode: 200, userMessages: ['Xong.'], userValidationMessages: [] };
    const recorded = step('customer POST /api/orders', 200, wrapped);
    expect(compare(recorded, 200, { totalVnd: 5000 })).toEqual([]);
    expect(compare(recorded, 200, { totalVnd: 5001 })).toEqual(['response.totalVnd: expected 5000, got 5001']);
    expect(compare(recorded, 200, { totalVnd: 5000, extra: true })).toHaveLength(1);
  });

  it('list a page as items with its place', () => {
    const pagination = {
      page: 2,
      per_page: 5,
      total: 6,
      total_pages: 2,
      has_next_page: false,
      has_previous_page: true,
    };
    const recorded = step('admin GET /api/admin/coupons', 200, { payload: { data: [{ code: 'A' }], pagination } });
    expect(compare(recorded, 200, { items: [{ code: 'A' }], page: 2, perPage: 5, total: 6 })).toEqual([]);
    expect(compare(recorded, 200, { items: [], page: 2, perPage: 5, total: 6 })).toHaveLength(1);
  });

  it('give money as whole numbers', () => {
    const recorded = step('admin GET /api/admin/commerce/money-operations', 200, [{ amountVnd: '1582000' }]);
    expect(compare(recorded, 200, [{ amountVnd: 1_582_000 }])).toEqual([]);
    expect(compare(recorded, 200, [{ amountVnd: '1582000' }])).toHaveLength(1);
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

  it('name the amounts of an order in VND, and tell its customer nothing about staff', () => {
    const order = { recipientName: 'A', subtotal: 5, total: 7, upfrontDueVnd: 0, tax: 0, confirmedByUserId: 9 };
    const items = [{ id: 1, orderId: 2, unitPrice: 5, modelSnapshot: null }];
    const answer = { recipientName: 'A', subtotalVnd: 5, totalVnd: 7, upfrontDueVnd: 0 };
    const newItems = [{ id: 1, unitPriceVnd: 5, modelSnapshot: null }];
    const own = step('customer GET /api/orders/<id>', 200, { ...order, items });
    expect(compare(own, 200, { ...answer, items: newItems })).toEqual([]);
    const forStaff = step('staff GET /api/admin/orders/<id>', 200, { ...order, items });
    expect(compare(forStaff, 200, { ...answer, items: newItems, confirmedByUserId: 9 })).toEqual([]);
  });

  it('keep the errors of the agent API word for word', () => {
    const error = { error: 'no approval grant', code: 'approval_required', reason: 'ask' };
    const recorded = step('guest POST /api/agent/v1/pricing/discounts', 403, error);
    expect(compare(recorded, 403, error)).toEqual([]);
    expect(compare(recorded, 403, { ...error, error: 'refused' })).toHaveLength(1);
  });
});

describe('intended differences', () => {
  it("never tell anything about someone else's order", () => {
    const recorded = step('customer POST /api/orders/<id>/refund-request', 403, todaysError(403, 'FORBIDDEN'));
    expect(compare(recorded, 404, { error: 'Not found.', code: 'not_found' })).toEqual([]);
    expect(compare(recorded, 403, { error: 'Not permitted.', code: 'forbidden' })).toHaveLength(2);
  });

  it("leave the owner's own refusals as they are", () => {
    const recorded = step('stranger POST /api/orders/<id>/refund-request', 409, todaysError(409));
    expect(compare(recorded, 409, { error: 'Too much.', code: 'conflict' })).toEqual([]);
  });

  it.each([
    'reservations',
    'reservations/expired',
    'product-conditions',
    'product-condition-tree',
    'product-condition-tree/review',
  ])('let employees read %s', (path) => {
    const read = step(`staff GET /api/admin/${path}`, 403, todaysError(403));
    expect(compare(read, 200, { items: [] })).toEqual([]);
  });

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
