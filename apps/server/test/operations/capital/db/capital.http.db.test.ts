import { randomUUID } from 'node:crypto';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const owner = signedInAs({ userId: 9, role: 'ADMIN', scopes: ['finance', 'compliance'] });
const admin = signedInAs({ userId: 10, role: 'ADMIN', scopes: ['finance', 'compliance'] });
const staff = signedInAs({ userId: 8, role: 'STAFF' });
const customer = signedInAs({ userId: 1, role: 'USER' });
const MILLION = 1_000_000;
/** Mondays, the last in another month. */
const [WEEK_1, WEEK_2, WEEK_3] = ['2026-08-17', '2026-08-24', '2026-08-31'] as const;

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     SELECT id, id || '@test.example', '-', 'Bảo', 'Lê', now(), now() FROM unnest(ARRAY[1, 9, 10]) AS id`,
  );
});
afterAll(() => app.close());
beforeEach(() =>
  sequelize.query(
    `TRUNCATE capital.capital_entry, capital.weekly_profit, capital.profit_allocation, capital.profit_payout,
              finance.finance_expense, finance.finance_expense_draft, finance.finance_cost_type CASCADE`,
  ),
);

const http = () => request(app.getHttpServer());
const get = (path: string) => http().get(`/api/v1/admin/finance/${path}`).set(owner);
const post = (path: string, body: object, key: string = randomUUID()) =>
  http().post(`/api/v1/admin/finance/${path}`).set(owner).set('Idempotency-Key', key).send(body);
const made = async <T = { readonly id: number }>(answer: PromiseLike<request.Response>): Promise<T> => {
  const { status, body } = await answer;
  expect({ status, body: body as object }).toMatchObject({ status: 201 });
  return body as T;
};

const putIn = (kind: 'OPENING' | 'ADD' | 'WITHDRAW', millions: number, effectiveOn: string, key?: string) => {
  const entry = { contributor: 'Bảo', paymentMethod: 'BANK_TRANSFER', note: 'Bank statement' };
  return post('capital', { ...entry, kind, amountVnd: millions * MILLION, effectiveOn }, key);
};
const addType = async (category: string): Promise<number> => {
  const type = { name: `${category} ${randomUUID()}`, category, basis: 'ACTUAL', unit: 'lần', unitCostVnd: 0 };
  return (await made(post('cost-types', { ...type, isActive: true }))).id;
};
const spend = async (category: string, amountVnd: number, incurredOn: string, more: object = {}, key?: string) => {
  const body = { costTypeId: await addType(category), quantity: 1, unitCostVnd: amountVnd, incurredOn, note: 'Bill' };
  return post('expenses', { ...body, ...more }, key);
};

interface ISummaryPeriod extends Readonly<Record<string, unknown>> {
  readonly from: string;
}
interface ISummary {
  readonly total: ISummaryPeriod;
  readonly periods: readonly ISummaryPeriod[];
  readonly stock: Readonly<Record<string, unknown>>;
}
const summary = async (from: string, to: string, groupBy = 'week'): Promise<ISummary> =>
  (await get(`summary?from=${from}&to=${to}&groupBy=${groupBy}`).expect(200)).body as ISummary;
/** Of the week that starts on this Monday. */
const week = async (monday: string): Promise<ISummaryPeriod> => {
  const sunday = new Date(Date.parse(monday) + 6 * 86_400_000).toISOString().slice(0, 10);
  return (await summary(monday, sunday)).total;
};

const close = (monday: string, millions: number, expectedVersion = 0) => {
  const closing = { source: 'MANUAL', netProfitVnd: millions * MILLION, expectedVersion, note: 'Checked by hand' };
  return post(`profit-weeks/${monday}/close`, closing);
};
const divide = (monday: string, percent: number, eligibleMillions: number, key?: string) => {
  const shares = { reinvestBps: percent * 100, withdrawBps: 10_000 - percent * 100 };
  const body = { ...shares, expectedEligibleVnd: eligibleMillions * MILLION, note: 'Decided by the owner' };
  return post(`profit-weeks/${monday}/allocate`, body, key);
};
const payOut = (allocationId: number, millions: number, fundMillions: number, key?: string) => {
  const payout = { amountVnd: millions * MILLION, fundBalanceVnd: fundMillions * MILLION, paidOn: WEEK_3 };
  return post(
    `profit-allocations/${allocationId}/payouts`,
    { ...payout, paymentMethod: 'BANK_TRANSFER', note: 'For the owner' },
    key,
  );
};

describe('the acceptance cases of the specification', () => {
  it('AC01: 30 million at the start and 5 and 3 million in one week are 38 million', async () => {
    await made(putIn('OPENING', 30, WEEK_1));
    await made(putIn('ADD', 5, '2026-08-18'));
    await made(putIn('ADD', 3, '2026-08-23'));
    expect(await week(WEEK_1)).toMatchObject({
      ...{ openingCapitalVnd: 0, initialCapitalVnd: 30 * MILLION, addedVnd: 8 * MILLION },
      closingCapitalVnd: 38 * MILLION,
    });
    expect(await week(WEEK_2)).toMatchObject({ openingCapitalVnd: 38 * MILLION, closingCapitalVnd: 38 * MILLION });
  });

  it('AC02: capital that is taken back is no spending', async () => {
    await made(putIn('OPENING', 30, WEEK_1));
    await made(putIn('WITHDRAW', 1, '2026-08-19'));
    expect(await week(WEEK_1)).toMatchObject({
      ...{ withdrawnVnd: MILLION, closingCapitalVnd: 29 * MILLION, spentVnd: 0 },
    });
  });

  it('AC03: goods and ads are spending, only the ads are running costs', async () => {
    await made(spend('PURCHASE', 4 * MILLION, WEEK_1));
    await made(spend('MARKETING', 500_000, WEEK_1));
    expect(await week(WEEK_1)).toMatchObject({
      ...{ purchaseVnd: 4 * MILLION, operatingVnd: 500_000, investmentOtherVnd: 0, spentVnd: 4_500_000 },
    });
  });

  it('AC04: a receipt of goods or a planned expense that nobody paid is no spending', async () => {
    const productId = await addProduct(sequelize);
    await sequelize.query(
      `WITH supplier AS (
         INSERT INTO inventory.supplier (name, created_at, updated_at) VALUES ('S', now(), now()) RETURNING id
       ), import AS (
         INSERT INTO inventory.stock_import (supplier_id, created_by_user_id, total_cost_vnd, created_at, updated_at)
         SELECT id, 9, 4000000, '2026-08-18', '2026-08-18' FROM supplier RETURNING id
       )
       INSERT INTO inventory.stock_import_item
         (stock_import_id, product_id, quantity, import_price_vnd, created_at, updated_at)
       SELECT id, :productId, 4, 1000000, '2026-08-18', '2026-08-18' FROM import`,
      { replacements: { productId } },
    );
    const draft = { costTypeId: await addType('PURCHASE'), quantity: 1, unitCostVnd: 4 * MILLION, note: 'PN-1' };
    await made(post('expense-drafts', { ...draft, plannedOn: '2026-08-18' }));
    expect(await week(WEEK_1)).toMatchObject({ spentVnd: 0 });
  });

  it('AC05: the same payment sent again is no second expense', async () => {
    const key = randomUUID();
    const bankReference = 'FT26230000001';
    const costTypeId = await addType('PURCHASE');
    const bill = { costTypeId, quantity: 1, unitCostVnd: 4 * MILLION, incurredOn: WEEK_1, note: 'Bill', bankReference };
    const first = await made(post('expenses', bill, key));
    expect((await made(post('expenses', bill, key))).id).toBe(first.id);
    expect((await post('expenses', { ...bill, note: 'Typed once more' })).status).toBe(409);
    expect(await week(WEEK_1)).toMatchObject({ spentVnd: 4 * MILLION });
  });

  it('AC06: an expense that is taken back leaves the report on its day, and stays in the history', async () => {
    const { id } = await made(spend('MARKETING', 500_000, WEEK_1));
    const returned = await made(spend('TECHNOLOGY', 200_000, WEEK_1));
    await made(post(`expenses/${id}/reverse`, { note: 'Typed twice' }));
    await made(post(`expenses/${returned.id}/reverse`, { note: 'The host paid it back', incurredOn: WEEK_2 }));
    expect(await week(WEEK_1)).toMatchObject({ spentVnd: 200_000 });
    expect(await week(WEEK_2)).toMatchObject({ spentVnd: -200_000 });
    const listed = await get(`expenses?from=${WEEK_1}&to=${WEEK_2}`).expect(200);
    expect(listed.body).toMatchObject({ total: 4 });
  });

  it('AC07: a week in which nothing happened ends as it began', async () => {
    await made(putIn('OPENING', 30, WEEK_1));
    expect(await week(WEEK_2)).toMatchObject({
      ...{ openingCapitalVnd: 30 * MILLION, closingCapitalVnd: 30 * MILLION, spentVnd: 0, addedVnd: 0 },
    });
  });

  it('AC08: a month adds what happened and takes the balance of its last day', async () => {
    await made(putIn('OPENING', 30, '2026-08-01'));
    await made(putIn('ADD', 5, WEEK_1));
    await made(putIn('ADD', 3, WEEK_2));
    await made(putIn('WITHDRAW', 1, WEEK_3));
    await made(putIn('ADD', 9, '2026-09-01'));
    const { total, periods } = await summary('2026-08-01', '2026-09-30', 'month');
    expect(periods).toMatchObject([
      { from: '2026-08-01', addedVnd: 8 * MILLION, withdrawnVnd: MILLION, closingCapitalVnd: 37 * MILLION },
      { from: '2026-09-01', openingCapitalVnd: 37 * MILLION, closingCapitalVnd: 46 * MILLION },
    ]);
    expect(total).toMatchObject({ addedVnd: 17 * MILLION, closingCapitalVnd: 46 * MILLION });
  });

  it.each([
    ['get', 'summary'],
    ['get', 'capital'],
    ['post', 'capital'],
    ['get', 'capital/1'],
    ['post', 'capital/1/reverse'],
    ['get', 'profit-weeks'],
    ['get', `profit-weeks/${WEEK_1}`],
    ['post', `profit-weeks/${WEEK_1}/close`],
    ['post', `profit-weeks/${WEEK_1}/allocate`],
    ['post', 'profit-allocations/1/reverse'],
    ['post', 'profit-allocations/1/payouts'],
    ['get', 'profit-allocations/1'],
    ['post', 'profit-allocations/1/payouts/1/reverse'],
  ] as const)('AC09: %s %s is only for an admin trusted with money', async (method, path) => {
    const ask = (person: Record<string, string>) => http()[method](`/api/v1/admin/finance/${path}`).set(person);
    expect((await ask({})).status).toBe(401);
    expect((await ask(customer)).status).toBe(403);
    expect((await ask(staff)).status).toBe(403);
    const refused = await ask(signedInAs({ userId: 10, role: 'ADMIN' }));
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject({ reason: 'FINANCE_SCOPE_REQUIRED' });
    expect((await ask(admin)).status).not.toBe(403);
  });

  it('AC10: the stock is worth what it is now, and no period claims to know its value then', async () => {
    const { total, stock } = await summary(WEEK_1, WEEK_1);
    expect(Object.keys(total).filter((name) => /stock|inventory/i.test(name))).toEqual([]);
    expect(Date.now() - Date.parse(stock.asOf as string)).toBeLessThan(60_000);
  });

  it('AC11: 5 million at 70% are 3.5 million for the business and 1.5 million for the owner', async () => {
    await made(close(WEEK_1, 5));
    expect(await made(divide(WEEK_1, 70, 5))).toMatchObject({
      ...{ reinvestVnd: 3_500_000, withdrawVnd: 1_500_000, pendingVnd: 1_500_000, lossOffsetVnd: 0 },
    });
  });

  it.each([
    [-1, 10_001],
    [10_001, -1],
    [7_000, 2_000],
    [7_000, 4_000],
    [70.5, 9_929.5],
  ])('AC12: shares of %d and %d are refused', async (reinvestBps, withdrawBps) => {
    await made(close(WEEK_1, 5));
    const body = { reinvestBps, withdrawBps, expectedEligibleVnd: 5 * MILLION, note: 'Wrong' };
    expect((await post(`profit-weeks/${WEEK_1}/allocate`, body)).status).toBe(400);
  });

  it.each([-2, 0])('AC13: a week that earned %d million has nothing to divide', async (millions) => {
    const closed = await made(close(WEEK_1, millions));
    expect(closed).toMatchObject({ eligibleVnd: 0, allocation: null });
    const refused = await divide(WEEK_1, 70, 5);
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ reason: 'NOTHING_TO_ALLOCATE' });
  });

  it('AC14: dividing a week twice, also at once, enters the capital once', async () => {
    await made(close(WEEK_1, 5));
    const key = randomUUID();
    const answers = await Promise.all([divide(WEEK_1, 70, 5, key), divide(WEEK_1, 70, 5), divide(WEEK_1, 50, 5)]);
    expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([201, 409, 409]);
    const { reinvestedVnd, internalCapitalVnd } = await week(WEEK_1);
    expect([3_500_000, 2_500_000]).toContain(reinvestedVnd);
    expect(internalCapitalVnd).toBe(reinvestedVnd);
  });

  it('AC15: without enough money the part of the owner goes on waiting', async () => {
    await made(close(WEEK_1, 5));
    const { id } = await made(divide(WEEK_1, 70, 5));
    const refused = await payOut(id, 1.5, 1);
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ reason: 'FUND_TOO_LOW' });
    expect(await week(WEEK_1)).toMatchObject({ distributedVnd: 1_500_000, pendingVnd: 1_500_000, paidVnd: 0 });
  });

  it('AC16 and AC19: profit that is taken lowers the money of the shop, and no spending, capital or profit', async () => {
    await made(putIn('OPENING', 30, WEEK_1));
    await made(spend('OPERATING', 400_000, WEEK_1));
    await made(close(WEEK_1, 5));
    const { id } = await made(divide(WEEK_1, 70, 5));
    const { total: before } = await summary(WEEK_1, WEEK_3);
    const paid = await made<{ payouts: object[] }>(payOut(id, 1.5, 10));
    expect(paid).toMatchObject({
      ...{ paidVnd: 1_500_000, pendingVnd: 0 },
      payouts: [{ amountVnd: 1_500_000, fundBeforeVnd: 10 * MILLION, fundAfterVnd: 8_500_000 }],
    });
    const { total: after } = await summary(WEEK_1, WEEK_3);
    expect(after).toEqual({ ...before, paidVnd: 1_500_000, pendingVnd: 0 });
    expect(after).toMatchObject({ spentVnd: 400_000, netProfitVnd: 5 * MILLION, closingCapitalVnd: 30 * MILLION });
  });

  it('AC17: other shares leave the profit as it is', async () => {
    await made(close(WEEK_1, 5));
    const { id } = await made(divide(WEEK_1, 70, 5));
    await made(post(`profit-allocations/${id}/reverse`, { note: 'Half and half' }));
    await made(divide(WEEK_1, 50, 5));
    expect(await week(WEEK_1)).toMatchObject({
      ...{ netProfitVnd: 5 * MILLION, reinvestedVnd: 2_500_000, distributedVnd: 2_500_000 },
    });
  });

  it('AC18: the example of three weeks, with everything divided', async () => {
    await made(putIn('OPENING', 30, '2026-08-16'));
    for (const [monday, added, profit, percent] of [
      [WEEK_1, 2, 5, 70],
      [WEEK_2, 3, 5, 70],
      [WEEK_3, 2, 6, 50],
    ] as const) {
      await made(putIn('ADD', added, monday));
      await made(close(monday, profit));
      await made(divide(monday, percent, profit));
    }
    const { total, periods } = await summary(WEEK_1, '2026-09-06');
    expect(periods).toMatchObject([
      { openingBusinessCapitalVnd: 30 * MILLION, businessCapitalVnd: 35_500_000, cumulativeProfitVnd: 5 * MILLION },
      { openingBusinessCapitalVnd: 35_500_000, businessCapitalVnd: 42 * MILLION, cumulativeProfitVnd: 10 * MILLION },
      { openingBusinessCapitalVnd: 42 * MILLION, businessCapitalVnd: 47 * MILLION, cumulativeProfitVnd: 16 * MILLION },
    ]);
    expect(total).toMatchObject({
      ...{ netProfitVnd: 16 * MILLION, internalCapitalVnd: 10 * MILLION, distributedVnd: 6 * MILLION },
      ...{ unallocatedVnd: 0, closingCapitalVnd: 37 * MILLION, missingWeeks: 0 },
    });
  });

  it('AC20: profit that stays raises the capital inside the business, not what the owner put in', async () => {
    await made(putIn('OPENING', 30, WEEK_1));
    await made(close(WEEK_1, 5));
    await made(divide(WEEK_1, 70, 5));
    expect(await week(WEEK_1)).toMatchObject({
      ...{ internalCapitalVnd: 3_500_000, closingCapitalVnd: 30 * MILLION, businessCapitalVnd: 33_500_000 },
      ...{ addedVnd: 0, paidVnd: 0 },
    });
  });

  it('AC21: a loss lowers the profit so far, and comes first the week after', async () => {
    await made(close(WEEK_1, 5));
    await made(divide(WEEK_1, 70, 5));
    await made(close(WEEK_2, -2));
    expect((await divide(WEEK_2, 70, 2)).body).toMatchObject({ reason: 'NOTHING_TO_ALLOCATE' });
    expect(await week(WEEK_2)).toMatchObject({ cumulativeProfitVnd: 3 * MILLION, unallocatedVnd: -2 * MILLION });
    expect(await made(close(WEEK_3, 6))).toMatchObject({ eligibleVnd: 4 * MILLION });
    expect(await made(divide(WEEK_3, 50, 4))).toMatchObject({ lossOffsetVnd: 2 * MILLION, reinvestVnd: 2 * MILLION });
  });

  it('AC22: closing and dividing a week anew adds neither profit nor capital', async () => {
    await made(close(WEEK_1, 5));
    const { id } = await made(divide(WEEK_1, 70, 5));
    const paid = await made<{ payouts: { id: number }[] }>(payOut(id, 1, 10));
    expect((await close(WEEK_1, 4, 1)).body).toMatchObject({ reason: 'WEEK_ALLOCATED' });
    const takeBack = () => post(`profit-allocations/${id}/reverse`, { note: 'The rent was missing' });
    expect((await takeBack()).body).toMatchObject({ reason: 'PROFIT_PAID' });
    await made(post(`profit-allocations/${id}/payouts/${paid.payouts[0]!.id}/reverse`, { note: 'Put back' }));
    await made(takeBack());
    expect((await takeBack()).body).toMatchObject({ reason: 'ALLOCATION_ALREADY_REVERSED' });
    await made(close(WEEK_1, 4, 1));
    await made(divide(WEEK_1, 70, 4));
    expect((await summary(WEEK_1, WEEK_3)).total).toMatchObject({
      ...{ netProfitVnd: 4 * MILLION, cumulativeProfitVnd: 4 * MILLION, internalCapitalVnd: 2_800_000 },
      ...{ distributedVnd: 1_200_000, pendingVnd: 1_200_000, paidVnd: 0 },
    });
    const detail = (await get(`profit-weeks/${WEEK_1}`).expect(200)).body as {
      results: object[];
      allocations: object[];
    };
    expect(detail.results).toMatchObject([{ version: 2 }, { version: 1 }]);
    expect(detail.allocations).toMatchObject([
      { isReversed: false },
      {
        isReversed: true,
        reversalNote: 'The rent was missing',
        payouts: [{ amountVnd: -MILLION }, { isReversed: true }],
      },
    ]);
  });
});

describe('the book of capital', () => {
  it('knows the capital from before once, and nothing older', async () => {
    await made(putIn('ADD', 1, WEEK_1));
    expect((await putIn('OPENING', 30, WEEK_2)).body).toMatchObject({ reason: 'ENTRY_BEFORE_OPENING' });
    const opening = await made(putIn('OPENING', 30, WEEK_1));
    expect((await putIn('OPENING', 40, WEEK_1)).body).toMatchObject({ reason: 'OPENING_KNOWN' });
    expect((await putIn('ADD', 1, '2026-08-16')).body).toMatchObject({ reason: 'ENTRY_BEFORE_OPENING' });
    await made(post(`capital/${opening.id}/reverse`, { note: 'It was 40' }));
    await made(putIn('OPENING', 40, WEEK_1));
    expect(await week(WEEK_1)).toMatchObject({ closingCapitalVnd: 41 * MILLION });
  });

  it('keeps every entry, and takes each back once', async () => {
    const { id } = await made(putIn('ADD', 5, WEEK_1));
    const takeBack = () => post(`capital/${id}/reverse`, { note: 'Typed twice' });
    const reversal = await made(takeBack());
    expect((await takeBack()).body).toMatchObject({ reason: 'ENTRY_ALREADY_REVERSED' });
    expect((await post(`capital/${reversal.id}/reverse`, { note: 'x' })).body).toMatchObject({
      reason: 'ENTRY_IS_REVERSAL',
    });
    expect((await post('capital/999999/reverse', { note: 'x' })).status).toBe(404);
    expect((await get(`capital/${id}`).expect(200)).body).toMatchObject({ id, isReversed: true });
    expect((await get('capital/999999')).status).toBe(404);
    expect((await get(`capital?from=${WEEK_1}&to=${WEEK_2}`).expect(200)).body).toMatchObject({
      ...{ total: 2, hasOpening: false },
      items: [
        { id: reversal.id, amountVnd: -5 * MILLION, reversesId: id },
        { id, isReversed: true },
      ],
    });
    await expect(sequelize.query('UPDATE capital.capital_entry SET amount_vnd = 1')).rejects.toThrow('append-only');
    await expect(sequelize.query('DELETE FROM capital.capital_entry')).rejects.toThrow('append-only');
  });

  it('adds one entry for one key', async () => {
    const key = randomUUID();
    const answers = await Promise.all([putIn('ADD', 5, WEEK_1, key), putIn('ADD', 5, WEEK_1, key)]);
    expect(answers.map(({ status }) => status)).not.toContain(500);
    await putIn('ADD', 5, WEEK_1, key);
    expect(await week(WEEK_1)).toMatchObject({ addedVnd: 5 * MILLION });
  });

  it.each([
    { amountVnd: 0 },
    { amountVnd: -5 },
    { amountVnd: 1.5 },
    { contributor: ' ' },
    { note: '' },
    { kind: 'GIFT' },
  ])('refuses %j', async (wrong) => {
    const entry = { kind: 'ADD', contributor: 'Bảo', amountVnd: 5, effectiveOn: WEEK_1, paymentMethod: 'CASH' };
    expect((await post('capital', { ...entry, note: 'Bank', ...wrong })).status).toBe(400);
  });

  it('refuses a day that has not come', async () => {
    expect((await putIn('ADD', 5, '2099-01-01')).body).toMatchObject({ reason: 'FUTURE_DAY' });
  });
});

describe('closing a week', () => {
  const report = (expectedProfitVnd: number, expectedVersion = 0) =>
    post(`profit-weeks/${WEEK_1}/close`, { source: 'REPORT', expectedProfitVnd, expectedVersion, note: 'As reported' });

  it('takes the profit of the books, in which goods and equipment are no cost', async () => {
    await made(spend('OPERATING', 300_000, WEEK_1));
    await made(spend('PURCHASE', 4 * MILLION, WEEK_1));
    await made(spend('EQUIPMENT', 2 * MILLION, WEEK_1));
    expect((await get(`profit-weeks/${WEEK_1}`).expect(200)).body).toMatchObject({
      ...{ isFinished: true, result: null, eligibleVnd: null, report: { profitVnd: -300_000, expenseVnd: 300_000 } },
    });
    expect((await report(-200_000)).body).toMatchObject({ reason: 'PROFIT_CHANGED' });
    expect(await made(report(-300_000))).toMatchObject({ result: { source: 'REPORT', netProfitVnd: -300_000 } });
  });

  it('needs the owner to type the profit while the books do not know it', async () => {
    const deliveredAt = new Date('2026-08-18T05:00:00Z');
    const columns = { status: 'DELIVERED', created_at: deliveredAt, delivered_at: deliveredAt };
    await addOrder(sequelize, [await addProduct(sequelize)], columns);
    expect((await get(`profit-weeks/${WEEK_1}`).expect(200)).body).toMatchObject({
      report: { profitVnd: null, quality: { unreviewedOrders: 1 } },
    });
    expect((await report(0)).body).toMatchObject({ reason: 'PROFIT_UNKNOWN' });
    expect(await made(close(WEEK_1, 1))).toMatchObject({ result: { source: 'MANUAL', netProfitVnd: MILLION } });
  });

  it('says which finished weeks are missing instead of counting them as 0', async () => {
    await made(putIn('OPENING', 30, WEEK_1));
    await made(close(WEEK_2, 5));
    expect(await week(WEEK_1)).toMatchObject({ netProfitVnd: null, missingWeeks: 1 });
    expect((await summary(WEEK_1, WEEK_2)).total).toMatchObject({ netProfitVnd: 5 * MILLION, missingWeeks: 1 });
    const listed = (await get(`profit-weeks?from=${WEEK_1}&to=${WEEK_2}`).expect(200)).body as object[];
    expect(listed).toMatchObject([
      { weekStart: WEEK_2, weekEnd: '2026-08-30', result: { version: 1 }, eligibleVnd: 5 * MILLION },
      { weekStart: WEEK_1, result: null, eligibleVnd: null },
    ]);
  });

  it('waits for the end of the week, starts on a Monday, and sees who was faster', async () => {
    const today = new Date();
    const monday = new Date(today.getTime() - ((today.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
    expect((await close(monday, 1)).body).toMatchObject({ reason: 'WEEK_NOT_FINISHED' });
    expect((await close('2026-08-18', 1)).body).toMatchObject({ reason: 'NOT_A_MONDAY' });
    expect((await close('2026-02-30', 1)).status).toBe(400);
    const answers = await Promise.all([close(WEEK_1, 1), close(WEEK_1, 2)]);
    expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([201, 409]);
  });
});

describe('paying the owner', () => {
  const divided = async () => {
    await made(close(WEEK_1, 5));
    return made(divide(WEEK_1, 70, 5));
  };

  it('happens in parts, never more than what waits', async () => {
    const { id } = await divided();
    expect(await made(payOut(id, 1, 10))).toMatchObject({ paidVnd: MILLION, pendingVnd: 500_000 });
    expect((await payOut(id, 1, 10)).body).toMatchObject({ reason: 'PAYOUT_TOO_LARGE' });
    expect(await made(payOut(id, 0.5, 0.5))).toMatchObject({ pendingVnd: 0, payouts: [{ fundAfterVnd: 0 }, {}] });
  });

  it('is booked once for one key, and two at once cannot take more than there is', async () => {
    const { id } = await divided();
    const key = randomUUID();
    await made(payOut(id, 0.5, 10, key));
    expect(await made(payOut(id, 0.5, 10, key))).toMatchObject({ paidVnd: 500_000 });
    const answers = await Promise.all([payOut(id, 1, 10), payOut(id, 1, 10)]);
    expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([201, 409]);
  });

  it('is on a day between the week and today', async () => {
    const { id } = await divided();
    const payout = { amountVnd: 1, fundBalanceVnd: 1, paymentMethod: 'CASH', note: 'x' };
    for (const paidOn of ['2026-08-16', '2099-01-01'])
      expect((await post(`profit-allocations/${id}/payouts`, { ...payout, paidOn })).body).toMatchObject({
        reason: 'WRONG_PAYMENT_DAY',
      });
    expect((await payOut(999_999, 1, 1)).status).toBe(404);
    expect((await post(`profit-allocations/${id}/payouts/999999/reverse`, { note: 'x' })).status).toBe(404);
    expect((await get(`profit-allocations/${id}`).expect(200)).body).toMatchObject({ id, pendingVnd: 1_500_000 });
    expect((await get('profit-allocations/999999')).status).toBe(404);
  });
});
