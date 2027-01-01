import { randomUUID } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { StockFacade } from '#modules/catalog/inventory/index.js';
import { ExpensesService } from '#modules/operations/finance/services/expenses.service.js';
import { addOrder, addWaybill } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const staff = signedInAs({ userId: 8, role: 'STAFF' });
const admin = signedInAs({ userId: 9, role: 'ADMIN' });
const DAY = '2026-10-25';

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

const http = () => request(app.getHttpServer());
const get = (path: string) => http().get(`/api/v1/admin/finance/${path}`).set(admin);
const send = (method: 'post' | 'put', path: string, body: object, key: string = randomUUID(), person = admin) =>
  http()[method](`/api/v1/admin/finance/${path}`).set(person).set('Idempotency-Key', key).send(body);
const post = (path: string, body: object, key?: string, person?: typeof admin) => send('post', path, body, key, person);

interface ICostType {
  readonly id: number;
  readonly name: string;
  readonly version: number;
}
interface IExpense {
  readonly id: number;
  readonly amountVnd: number;
}
const TAPE = { category: 'PACKAGING', basis: 'QUANTITY', unit: 'm', unitCostVnd: 4_000, isActive: true };
const addCostType = async (body: object = {}): Promise<ICostType> => {
  const added = await post('cost-types', { ...TAPE, name: `Tape ${randomUUID()}`, ...body });
  expect(added.status).toBe(201);
  return added.body as ICostType;
};
const addExpense = async (body: object = {}): Promise<IExpense> => {
  const costTypeId = 'costTypeId' in body ? {} : { costTypeId: (await addCostType()).id };
  const added = await post('expenses', { ...costTypeId, quantity: 1, incurredOn: DAY, note: 'Invoice 7', ...body });
  expect(added.body).toMatchObject({ id: expect.any(Number) as number });
  return added.body as IExpense;
};
const count = async (table: string) => {
  const [row] = await sequelize.query<{ total: number }>(`SELECT count(*)::integer AS total FROM ${table}`, {
    type: QueryTypes.SELECT,
  });
  return row!.total;
};

describe('cost types', () => {
  it('are listed with those in use first, then by name', async () => {
    const retired = await addCostType({ name: 'A retired one', isActive: false });
    const second = await addCostType({ name: 'C' });
    const first = await addCostType({ name: 'B' });
    const listed = (await get('cost-types').expect(200)).body as ICostType[];
    expect(listed.map(({ id }) => id)).toEqual([first.id, second.id, retired.id]);
    expect(listed[0]).toEqual({ ...TAPE, id: first.id, name: 'B', version: 1 });
  });

  it('have one name at a time, which is free again after removal', async () => {
    const type = await addCostType({ name: 'Bubble wrap' });
    const taken = await post('cost-types', { ...TAPE, name: ' Bubble wrap ' });
    expect(taken.status).toBe(409);
    expect(taken.body).toMatchObject({ reason: 'COST_TYPE_NAME_TAKEN' });

    const remove = (expectedVersion: number) => post(`cost-types/${type.id}/remove`, { expectedVersion });
    expect((await remove(2)).body).toMatchObject({ reason: 'COST_TYPE_CHANGED' });
    expect((await remove(1)).body).toEqual({ removed: true });
    expect((await remove(2)).status).toBe(404);
    expect((await addCostType({ name: 'Bubble wrap' })).id).not.toBe(type.id);
  });

  it('are saved once when two admins add the same name at once', async () => {
    const answers = await Promise.all(Array.from({ length: 5 }, () => post('cost-types', { ...TAPE, name: 'Glue' })));
    expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([201, 409, 409, 409, 409]);
  });

  it('are not changed by somebody who saw an older version, and every version is kept', async () => {
    const { id, name } = await addCostType();
    const update = (expectedVersion: number) =>
      send('put', `cost-types/${id}`, { ...TAPE, name, unitCostVnd: 9_000, expectedVersion });
    expect((await update(1)).body).toMatchObject({ version: 2, unitCostVnd: 9_000 });
    const stale = await update(1);
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ reason: 'COST_TYPE_CHANGED' });

    const history = await sequelize.query(
      `SELECT snapshot->'version' AS version, snapshot->'unitCostVnd' AS price, actor_user_id AS actor
         FROM finance.finance_config_audit WHERE cost_type_id = :id ORDER BY id`,
      { replacements: { id }, type: QueryTypes.SELECT },
    );
    expect(history).toEqual([
      { version: 1, price: 4_000, actor: 9 },
      { version: 2, price: 9_000, actor: 9 },
    ]);
  });

  it.each([{ name: ' ' }, { unit: '' }, { category: 'TRAVEL' }, { unitCostVnd: 1.5 }, { unitCostVnd: -1 }])(
    'refuses %j',
    async (wrong) => {
      expect((await post('cost-types', { ...TAPE, name: 'Wrong', ...wrong })).status).toBe(400);
    },
  );
});

describe('recording an expense', () => {
  it('copies the price and unit of that day, which later changes do not touch', async () => {
    const type = await addCostType();
    const expense = await addExpense({ costTypeId: type.id, quantity: 1.5 });
    expect(expense).toMatchObject({
      name: type.name,
      unit: 'm',
      quantity: 1.5,
      unitCostVnd: 4_000,
      amountVnd: 6_000,
      typeVersion: 1,
      incurredOn: DAY,
      recordedByUserId: 9,
      orderId: null,
      reversesId: null,
    });
    await send('put', `cost-types/${type.id}`, { ...TAPE, name: type.name, unit: 'roll', expectedVersion: 1 });
    const listed = await get(`expenses?from=${DAY}&to=${DAY}&perPage=100`).expect(200);
    const { items } = listed.body as { items: IExpense[] };
    expect(items.find(({ id }) => id === expense.id)).toMatchObject({ unit: 'm', amountVnd: 6_000, isReversed: false });
  });

  it('needs a cost type in use, in the version the admin saw', async () => {
    const type = await addCostType({ isActive: false });
    const expense = { costTypeId: type.id, quantity: 1, incurredOn: DAY, note: 'Invoice' };
    const refused = await post('expenses', expense);
    expect(refused.status).toBe(400);
    expect(refused.body).toMatchObject({ reason: 'COST_TYPE_UNAVAILABLE' });
    await send('put', `cost-types/${type.id}`, { ...TAPE, name: type.name, expectedVersion: 1 });
    const stale = await post('expenses', { ...expense, expectedTypeVersion: 1 });
    expect(stale.status).toBe(409);
    expect((await post('expenses', { ...expense, expectedTypeVersion: 2 })).status).toBe(201);
    expect((await post('expenses', { ...expense, costTypeId: 999_999 })).status).toBe(400);
  });

  it('asks for the order of a cost per order', async () => {
    const { id: costTypeId } = await addCostType({ basis: 'ORDER' });
    const { id: orderId } = await addOrder(sequelize, [await addProduct(sequelize)]);
    const expense = { costTypeId, quantity: 1, incurredOn: DAY, note: 'Packing' };
    expect((await post('expenses', expense)).body).toMatchObject({ reason: 'ORDER_REQUIRED' });
    expect((await post('expenses', { ...expense, orderId: 999_999 })).status).toBe(404);
    expect((await post('expenses', { ...expense, orderId })).body).toMatchObject({ orderId });
  });

  it('adds one entry for one key, also after the answer was forgotten', async () => {
    const { id: costTypeId } = await addCostType();
    const service = app.get(ExpensesService);
    const payment = { paymentMethod: null, documentCode: null, bankReference: null };
    const expense = { ...payment, costTypeId, orderId: null, quantity: 2, incurredOn: DAY, note: 'Retry' };
    const asked = { actorUserId: 9, requestKey: randomUUID() };
    const before = await count('finance.finance_expense');
    const [first, second] = await Promise.all([service.record(expense, asked), service.record(expense, asked)]);
    expect(second.id).toBe(first.id);
    await expect(service.record({ ...expense, quantity: 3 }, asked)).rejects.toMatchObject({
      reason: 'REQUEST_KEY_REUSED',
    });
    expect(await count('finance.finance_expense')).toBe(before + 1);
    // The key of one admin is not the key of another.
    expect((await service.record(expense, { ...asked, actorUserId: 10 })).id).not.toBe(first.id);
  });

  it('needs a key', async () => {
    const answer = await http().post('/api/v1/admin/finance/expenses').set(admin).send({});
    expect(answer.status).toBe(400);
  });

  it.each([
    { quantity: 0 },
    { quantity: 0.0005 },
    { quantity: 1_000_001 },
    { note: ' ' },
    { incurredOn: '2026-02-30' },
  ])('refuses %j', async (wrong) => {
    const { id: costTypeId } = await addCostType();
    const expense = { costTypeId, quantity: 1, incurredOn: DAY, note: 'Invoice', ...wrong };
    expect((await post('expenses', expense)).status).toBe(400);
  });
});

describe('taking an expense back', () => {
  it('adds one opposite entry on the same day and leaves the original as it is', async () => {
    const original = await addExpense({ quantity: 2 });
    const reversal = await post(`expenses/${original.id}/reverse`, { note: 'Typed twice' });
    expect(reversal.status).toBe(201);
    expect(reversal.body).toMatchObject({
      reversesId: original.id,
      quantity: -2,
      amountVnd: -original.amountVnd,
      incurredOn: DAY,
      note: 'Typed twice',
    });
    const again = await post(`expenses/${original.id}/reverse`, { note: 'Once more' });
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({ reason: 'EXPENSE_ALREADY_REVERSED' });
    const ofReversal = await post(`expenses/${(reversal.body as IExpense).id}/reverse`, { note: 'Back again' });
    expect(ofReversal.body).toMatchObject({ code: 'invalid_request', reason: 'EXPENSE_IS_REVERSAL' });
    expect((await post('expenses/999999/reverse', { note: 'Missing' })).status).toBe(404);
  });

  it('is safe to send twice', async () => {
    const { id } = await addExpense();
    const asked = { actorUserId: 9, requestKey: randomUUID() };
    const service = app.get(ExpensesService);
    const [first, second] = await Promise.all([
      service.reverse(id, { note: 'Mistake' }, asked),
      service.reverse(id, { note: 'Mistake' }, asked),
    ]);
    expect(second.id).toBe(first.id);
  });

  it('is the only way to correct the books', async () => {
    const { id } = await addExpense();
    const change = (sql: string) => sequelize.query(sql, { replacements: { id } });
    await expect(change('UPDATE finance.finance_expense SET amount_vnd = 0 WHERE id = :id')).rejects.toThrow(
      'append-only',
    );
    await expect(change('DELETE FROM finance.finance_expense WHERE id = :id')).rejects.toThrow('append-only');
  });
});

describe('money that came back later', () => {
  it('is booked on that day, never before the expense', async () => {
    const { id, amountVnd } = await addExpense({ incurredOn: '2026-09-10' });
    const reverse = (incurredOn: string) => post(`expenses/${id}/reverse`, { note: 'Refunded', incurredOn });
    expect((await reverse('2026-09-09')).body).toMatchObject({ reason: 'REVERSAL_BEFORE_ENTRY' });
    expect((await reverse('2026-09-20')).body).toMatchObject({ amountVnd: -amountVnd, incurredOn: '2026-09-20' });
  });
});

describe('how an expense was paid', () => {
  it('names a bank transfer once, and again when the entry was taken back', async () => {
    const payment = { paymentMethod: 'BANK_TRANSFER', bankReference: 'FT26300000001', documentCode: 'PN-12' };
    const first = await addExpense(payment);
    expect(first).toMatchObject({ ...payment, buybackRequestId: null });
    const { id: costTypeId } = await addCostType();
    const again = { ...payment, costTypeId, quantity: 1, incurredOn: DAY, note: 'Typed again' };
    const refused = await post('expenses', { ...again, bankReference: 'ft26300000001' });
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ reason: 'PAYMENT_REFERENCE_REUSED' });
    await post(`expenses/${first.id}/reverse`, { note: 'Wrong type' });
    expect((await post('expenses', again)).status).toBe(201);
  });

  it('finds an expense by its group, method, person and words', async () => {
    const day = '2026-05-05';
    const { id: goods } = await addCostType({ category: 'PURCHASE', basis: 'ACTUAL', name: 'Goods of May' });
    const { id: ads } = await addCostType({ category: 'MARKETING', basis: 'ACTUAL', name: 'Ads of May' });
    const bought = await addExpense({
      costTypeId: goods,
      incurredOn: day,
      documentCode: 'PN-77',
      paymentMethod: 'CASH',
    });
    const promoted = await addExpense({ costTypeId: ads, incurredOn: day, note: 'Bài đăng tháng Năm' });
    const find = async (query: string) => {
      const answer = await get(`expenses?from=${day}&to=${day}&${query}`).expect(200);
      return (answer.body as { items: IExpense[] }).items.map(({ id }) => id);
    };
    expect(await find('group=PURCHASE')).toEqual([bought.id]);
    expect(await find('group=OPERATING')).toEqual([promoted.id]);
    expect(await find('category=MARKETING')).toEqual([promoted.id]);
    expect(await find('group=PURCHASE&category=MARKETING')).toEqual([]);
    expect(await find('paymentMethod=CASH')).toEqual([bought.id]);
    expect(await find('q=pn-77')).toEqual([bought.id]);
    expect(await find('q=thang nam')).toEqual([promoted.id]);
    expect(await find('recordedByUserId=9')).toEqual([promoted.id, bought.id]);
    expect(await find('recordedByUserId=10')).toEqual([]);
  });
});

describe('an expense that is not paid yet', () => {
  const addDraft = async () => {
    const { id: costTypeId } = await addCostType();
    const draft = { costTypeId, quantity: 2, plannedOn: DAY, note: 'Invoice 9', documentCode: 'HD-9' };
    return (await post('expense-drafts', draft).then(({ body }) => body as object)) as { id: number; version: number };
  };
  const waiting = async () => ((await get('expense-drafts').expect(200)).body as { id: number }[]).map(({ id }) => id);

  it('is in no book until it is paid, once', async () => {
    const before = await count('finance.finance_expense');
    const draft = await addDraft();
    expect(draft).toMatchObject({ amountVnd: 8_000, version: 1 });
    expect(await waiting()).toContain(draft.id);
    expect(await count('finance.finance_expense')).toBe(before);

    const pay = () =>
      post(`expense-drafts/${draft.id}/pay`, { expectedVersion: 1, paidOn: '2026-10-27', paymentMethod: 'CASH' });
    const answers = await Promise.all([pay(), pay()]);
    expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([201, 409]);
    expect(answers.find(({ status }) => status === 201)?.body).toMatchObject({
      ...{ amountVnd: 8_000, incurredOn: '2026-10-27', paymentMethod: 'CASH', documentCode: 'HD-9' },
    });
    expect(await count('finance.finance_expense')).toBe(before + 1);
    expect(await waiting()).not.toContain(draft.id);
  });

  it('can be dropped, in the version the admin saw', async () => {
    const { id } = await addDraft();
    const remove = (expectedVersion: number) => post(`expense-drafts/${id}/remove`, { expectedVersion });
    expect((await remove(2)).body).toMatchObject({ reason: 'EXPENSE_DRAFT_CHANGED' });
    expect((await remove(1)).body).toEqual({ removed: true });
    expect((await remove(2)).status).toBe(404);
    expect(await waiting()).not.toContain(id);
  });
});

describe('what the shop paid a customer for a unit', () => {
  it('is in the books by itself, once, as a purchase', async () => {
    const payment = {
      ...{ requestId: 501, amountVnd: 700_000, externalReference: 'FT26300000777', actorUserId: 9 },
      paidAt: new Date('2026-10-24T18:00:00Z'),
    };
    const service = app.get(ExpensesService);
    const [first, second] = await Promise.all([service.bookBuyback(payment), service.bookBuyback(payment)]);
    expect(second.id).toBe(first.id);
    expect(first).toMatchObject({
      ...{ category: 'PURCHASE', group: 'PURCHASE', amountVnd: 700_000, incurredOn: DAY },
      ...{ buybackRequestId: 501, bankReference: 'FT26300000777', paymentMethod: 'BANK_TRANSFER' },
    });
    // An admin can take it back; the event that comes once more does not bring it back.
    await post(`expenses/${first.id}/reverse`, { note: 'The customer took the unit home' });
    expect((await service.bookBuyback(payment)).id).toBe(first.id);
  });
});

describe('the list of expenses', () => {
  it('has the days of Vietnam, the newest first, in pages that never overlap', async () => {
    const { id: costTypeId } = await addCostType();
    const ids: number[] = [];
    for (const incurredOn of ['2026-08-01', '2026-08-31', '2026-08-31', '2026-09-01'])
      ids.push((await addExpense({ costTypeId, incurredOn })).id);
    const page = async (number: number) =>
      (await get(`expenses?from=2026-08-01&to=2026-08-31&perPage=2&page=${number}`).expect(200)).body as {
        items: IExpense[];
        total: number;
      };
    const [first, second] = [await page(1), await page(2)];
    expect(first.total).toBe(3);
    expect([...first.items, ...second.items].map(({ id }) => id)).toEqual([ids[2], ids[1], ids[0]]);
    expect((await get('expenses?from=2026-09-02&to=2026-09-01')).status).toBe(400);
  });
});

describe('what the goods of an order cost', () => {
  const addSale = async (columns: Readonly<Record<string, unknown>> = {}) => {
    const { id, lineIds } = await addOrder(
      sequelize,
      [await addProduct(sequelize), await addProduct(sequelize)],
      columns,
    );
    const review = (unitCostVnd: number | null, body: object = {}) => ({
      expectedVersion: 0,
      items: lineIds.map((orderItemId) => ({ orderItemId, unitCostVnd })),
      costsReviewed: unitCostVnd !== null,
      note: 'Matched with the invoices',
      ...body,
    });
    return { id, lineIds, review };
  };

  it('is kept in versions that never change the order', async () => {
    const { id, review } = await addSale();
    await addWaybill(sequelize, id);
    const { id: costTypeId } = await addCostType();
    const expense = await addExpense({ costTypeId, orderId: id });
    const before = (await get(`orders/${id}`).expect(200)).body as object;
    expect(before).toMatchObject({ id, review: null, reviews: [], expenses: [{ id: expense.id }] });
    expect(before).toMatchObject({
      shipments: [{ trackingNumber: null, shippingFeeVnd: 0, status: 'AWAITING_PICKUP' }],
    });

    const save = (body: object) => post(`orders/${id}/reviews`, body);
    expect((await save(review(null))).body).toMatchObject({ version: 1, costsReviewed: false, reviewedByUserId: 9 });
    const stale = await save(review(150_000));
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ reason: 'ORDER_REVIEW_CHANGED' });
    expect((await save(review(150_000, { expectedVersion: 1 }))).body).toMatchObject({
      version: 2,
      costsReviewed: true,
    });

    const after = (await get(`orders/${id}`).expect(200)).body as { reviews: { version: number }[] };
    expect(after).toMatchObject({ review: { version: 2 }, subtotalVnd: 1_000_000, totalVnd: 1_000_000 });
    expect(after.reviews.map(({ version }) => version)).toEqual([2, 1]);
    await expect(
      sequelize.query('UPDATE finance.finance_order_review SET note = :note', { replacements: { note: 'Changed' } }),
    ).rejects.toThrow('append-only');
  });

  it('is complete only when every line is named once and has a cost', async () => {
    const { id, lineIds, review } = await addSale();
    const save = (body: object) => post(`orders/${id}/reviews`, body);
    const unknown = await save(review(null, { costsReviewed: true }));
    expect(unknown.status).toBe(400);
    expect(unknown.body).toMatchObject({ reason: 'LINE_COST_MISSING' });
    expect((await save(review(1_000, { note: '' }))).status).toBe(400);
    const twice = lineIds.map(() => ({ orderItemId: lineIds[0], unitCostVnd: 1_000 }));
    expect((await save(review(1_000, { items: twice }))).body).toMatchObject({ reason: 'ORDER_LINES_INCOMPLETE' });
    expect((await post('orders/999999/reviews', review(1_000))).status).toBe(404);
    expect((await get('orders/999999')).status).toBe(404);
  });

  it('comes from the stock when the admin enters no other', async () => {
    const { id, lineIds, review } = await addSale();
    const { items } = (await get(`orders/${id}`).expect(200)).body as { items: { productId: number }[] };
    const unitOfWork = app.get<IUnitOfWork>(UNIT_OF_WORK);
    const goods = items.map(({ productId }) => ({ productId, quantity: 1 }));
    await unitOfWork.run((transaction) => app.get(StockFacade).take(goods, { type: 'order', id }, transaction));

    const costs = lineIds.map((lineId) => ({ id: lineId, stockCostVnd: 500_000 }));
    expect((await get(`orders/${id}`)).body).toMatchObject({ items: costs });
    expect((await get(`orders?q=${id}`)).body).toMatchObject({ items: [{ id, items: costs }] });
    const saved = await post(`orders/${id}/reviews`, review(null, { costsReviewed: true }));
    expect(saved.body).toMatchObject({ version: 1, costsReviewed: true });
  });

  it('is saved once when two admins save at once', async () => {
    const { id, review } = await addSale();
    const answers = await Promise.all([1_000, 2_000].map((cost) => post(`orders/${id}/reviews`, review(cost))));
    expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([201, 409]);
  });

  it('is listed by the day of the order, and found by number or name', async () => {
    const createdAt = new Date('2026-07-31T17:30:00Z');
    const mine = await addSale({ created_at: createdAt, recipient_name: 'Trần 100% Mai' });
    const other = await addSale({ created_at: createdAt });
    await post(`orders/${mine.id}/reviews`, mine.review(5_000));
    const search = async (query: string) => {
      const answer = await get(`orders?from=2026-08-01&to=2026-08-01&${query}`).expect(200);
      return answer.body as { items: { id: number }[]; total: number };
    };
    const all = await search('');
    expect(all.total).toBe(2);
    expect(all.items.map(({ id }) => id)).toEqual([other.id, mine.id]);
    expect(all.items[1]).toMatchObject({ review: { version: 1 }, items: [{ partnerId: null }, {}] });
    expect((await search('q=100%25')).items.map(({ id }) => id)).toEqual([mine.id]);
    expect((await search(`q=${other.id}`)).items.map(({ id }) => id)).toEqual([other.id]);
    expect((await get('orders?from=2026-07-31&to=2026-07-31').expect(200)).body).toMatchObject({ total: 0 });
  });
});

describe('access', () => {
  it.each([
    ['get', 'cost-types'],
    ['post', 'cost-types'],
    ['put', 'cost-types/1'],
    ['post', 'cost-types/1/remove'],
    ['get', 'expenses'],
    ['post', 'expenses'],
    ['post', 'expenses/1/reverse'],
    ['get', 'expense-drafts'],
    ['post', 'expense-drafts'],
    ['post', 'expense-drafts/1/pay'],
    ['post', 'expense-drafts/1/remove'],
    ['get', 'orders'],
    ['get', 'orders/1'],
    ['post', 'orders/1/reviews'],
  ] as const)('%s %s is only for an admin', async (method, path) => {
    const ask = (person: Record<string, string>) => http()[method](`/api/v1/admin/finance/${path}`).set(person);
    expect((await ask({})).status).toBe(401);
    expect((await ask(customer)).status).toBe(403);
    expect((await ask(staff)).status).toBe(403);
  });
});
