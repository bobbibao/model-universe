import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { jwtVerify } from 'jose';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { startAgentServer } from '#test/fakes/fake-agent-server.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const ACTOR_SECRET = 'the actor secret of this test, long enough';
const CUSTOMER = { userId: 501, role: 'USER' } as const;
const PENDING = 'Chưa có thao tác nào được thực hiện';
const DROPPED = 'Mình chưa chuẩn bị được thao tác bạn yêu cầu';

interface IEvent {
  readonly type: string;
  readonly step?: string;
  readonly kind?: string;
  readonly delta?: string;
  readonly answer?: string;
  readonly reference?: string;
  readonly products?: readonly { readonly id: number; readonly salePriceVnd: number }[];
  readonly sources?: readonly { readonly label: string; readonly path: string }[];
  readonly actions?: readonly Readonly<Record<string, unknown>>[];
}
interface IAgentRequest {
  readonly readsAllowed: boolean;
  readonly path: string;
  readonly route?: unknown;
  readonly catalog: readonly Readonly<Record<string, unknown>>[];
  readonly observations: readonly { readonly data?: Record<string, unknown>; readonly error?: string }[];
}

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let agent: Awaited<ReturnType<typeof startAgentServer>>;
beforeAll(async () => {
  agent = await startAgentServer();
  process.env.AGENT_SERVER_URL = agent.url;
  process.env.AGENT_ACTOR_SECRET = ACTOR_SECRET;
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(`
    INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
    SELECT id, id || '@example.com', 'x', 'An', 'Nguyễn', now(), now() FROM generate_series(501, 504) id`);
});
afterAll(async () => {
  await app.close();
  agent.close();
});
beforeEach(() => {
  agent.reset();
});

/** The next round of the agent decides this. */
const decide = (decision: object, ...before: { event: string; data: unknown }[]) =>
  agent.run(...before, { event: 'updates', data: { plan: { decision: { reads: [], actions: [], ...decision } } } });
const send = (body: object, actor?: Parameters<typeof signedInAs>[0]) =>
  request(app.getHttpServer())
    .post('/api/v1/assistant/chat')
    .set(actor ? signedInAs(actor) : {})
    .send({ message: 'Xin chào', ...body });
const ask = async (body: object, actor?: Parameters<typeof signedInAs>[0]) => {
  const answer = await send(body, actor).expect(200);
  const events = answer.text
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line) as IEvent);
  return { events, last: events.at(-1)!, headers: answer.headers };
};
const askedOfAgent = () =>
  agent.received.map(({ body }) => (body as { input: { request: IAgentRequest } }).input.request);
const lastObservation = () => askedOfAgent().at(-1)!.observations.at(-1)!;

describe('a question to the shopping assistant', () => {
  it('reads the shop for the agent and shows the products of the shop before the text', async () => {
    const id = await addProduct(sequelize, { name: 'MG Barbatos Lupus', stock: 3 });
    decide({ reads: [{ kind: 'search_products', q: 'barbatos lupus', brand: null }], route: { intent: 'search' } });
    decide(
      { productIds: [id, 999_999], answer: 'Mẫu này còn hàng.' },
      { event: 'custom', data: { type: 'products', productIds: [id, 999_999] } },
      { event: 'custom', data: { type: 'answer', delta: 'Mẫu này ' } },
      { event: 'custom', data: { type: 'answer', delta: 'còn hàng.' } },
    );
    const { events, last, headers } = await ask({ message: 'Có Barbatos không?' });

    expect(events.map(({ type, step, kind }) => [type, step, kind].filter(Boolean).join(' '))).toEqual([
      'progress thinking',
      'progress read search_products',
      'progress analyzing',
      'products',
      'answer',
      'answer',
      'reply',
    ]);
    expect(events[3]!.products).toMatchObject([{ id, salePriceVnd: 1_000_000 }]);
    expect(last).toMatchObject({
      answer: 'Mẫu này còn hàng.',
      products: [{ id }],
      sources: [{ label: 'MG Barbatos Lupus', path: `/shop/product/${id}` }],
      actions: [],
    });
    expect(JSON.stringify(last)).not.toContain('500000');
    expect(headers).toMatchObject({ 'cache-control': 'no-store', 'x-accel-buffering': 'no' });

    const [first, second] = askedOfAgent();
    expect(first).toMatchObject({ readsAllowed: true, loggedIn: false, customer: null, catalog: [], path: '/' });
    expect(second).toMatchObject({
      route: { intent: 'search' },
      catalog: [{ id, name: 'MG Barbatos Lupus', condition: 'new', salePrice: 1_000_000, stock: 3 }],
      observations: [{ data: { count: 1, page: 1, productIds: [id] } }],
    });
  });

  it('runs only the customer graph, without a thread and as a customer, also for an admin', async () => {
    decide({ answer: 'Chào bạn.' });
    await ask({ thread_id: 'x', assistant_id: 'assistant' }, { userId: 7, role: 'ADMIN' });
    decide({ answer: 'Chào bạn.' });
    await ask({ message: 'Xin chào khách' });
    const subjects = await Promise.all(
      agent.received.map(async ({ route, headers, body }) => {
        expect(route).toBe('POST /runs/stream');
        expect(body).toMatchObject({ assistant_id: 'customer_assistant', on_disconnect: 'cancel' });
        expect(JSON.stringify(body)).not.toContain('thread_id');
        const token = headers.authorization!.replace('Bearer ', '');
        const { payload } = await jwtVerify(token, new TextEncoder().encode(ACTOR_SECRET));
        expect(payload.role).toBe('customer');
        return payload.sub;
      }),
    );
    expect(subjects).toEqual(['user:7', expect.stringMatching(/^guest:[0-9a-f-]{36}$/)]);
  });

  it('knows the product of the page, by its id or its slug', async () => {
    const id = await addProduct(sequelize, { slug: 'mg-exia-page', name: 'MG Exia' });
    for (const path of ['/san-pham/mg-exia-page', `/shop/product/${id}`]) {
      agent.reset();
      decide({ answer: 'Đây là MG Exia.' });
      await ask({ path });
      expect(askedOfAgent()[0]).toMatchObject({
        path: `/shop/product/${id}`,
        catalog: [{ id, conditionOptions: [{ productId: id }] }],
        observations: [{ kind: 'current_product', data: { productId: id } }],
      });
    }
    agent.reset();
    decide({ answer: 'Chào bạn.' });
    await ask({ path: '//evil.example/x' });
    expect(askedOfAgent()[0]!.path).toBe('/');
  });

  it('shows the agent what can be bought when all it found first is sold out', async () => {
    const soldOut = await addProduct(sequelize, { name: 'HG Gelgoog Cannon', stock: 0, price_vnd: 100_000 });
    const available = await addProduct(sequelize, { name: 'HG Gelgoog Marine', stock: 2, price_vnd: 900_000 });
    // Cheaper than the one in stock, and enough of them to fill the first page.
    for (let time = 0; time < 8; time++)
      await addProduct(sequelize, { name: `HG Gelgoog ${time}`, stock: 0, price_vnd: 200_000 });
    decide({ reads: [{ kind: 'search_products', q: 'gelgoog', sort: 'price_asc' }] });
    decide({ answer: 'Còn một mẫu.' });
    await ask({ message: 'Gelgoog nào rẻ nhất?' });
    const [found] = askedOfAgent()[1]!.observations as { data: { count: number; productIds: number[] } }[];
    expect(found!.data.count).toBe(10);
    expect(found!.data.productIds.slice(0, 2)).toEqual([available, soldOut]);
  });

  it('finds models for a customer who only says what kind of thing they want', async () => {
    const id = await addProduct(sequelize, { name: 'YR-02 Blade King', stock: 1, price_vnd: 700_000 });
    decide({ reads: [{ kind: 'search_products', q: 'mô hình', maxPrice: 700_000, minPrice: 700_000 }] });
    decide({ answer: 'Có một mẫu.' });
    await ask({ message: 'Có mô hình nào đúng 700 nghìn không?' });
    const [found] = askedOfAgent()[1]!.observations as { data: { productIds: number[] } }[];
    expect(found!.data.productIds).toContain(id);
  });

  it('finds a sold-out model also when the agent looked only for what is in stock', async () => {
    const id = await addProduct(sequelize, { name: 'SC-907 Percival', stock: 0 });
    decide({ reads: [{ kind: 'search_products', q: 'sc-907', inStock: true }] });
    decide({ answer: 'Hết hàng.' });
    await ask({ message: 'Có SC-907 không?' });
    const [found] = askedOfAgent()[1]!.observations as { data: object }[];
    expect(found!.data).toMatchObject({ count: 1, productIds: [id] });
  });

  it('offers what is in stock, said to be something else, when nothing has the words of the customer', async () => {
    const id = await addProduct(sequelize, { name: 'YR-02 Blade King', stock: 1, price_vnd: 610_000 });
    const soldOut = await addProduct(sequelize, { name: 'YR-04 Fire Lord', stock: 0, price_vnd: 610_000 });
    decide({ reads: [{ kind: 'search_products', q: 'ngầu ngầu', maxPrice: 610_000, minPrice: 610_000 }] });
    decide({ answer: 'Shop có mẫu khác.' });
    await ask({ message: 'Có con nào ngầu ngầu tầm 610 nghìn không?' });
    const [found] = askedOfAgent()[1]!.observations as {
      data: { count: number; note: string; productIds: number[] };
    }[];
    expect(found!.data).toMatchObject({ count: 0, note: expect.stringContaining('not what was asked for') as string });
    expect(found!.data.productIds).toContain(id);
    expect(found!.data.productIds).not.toContain(soldOut);
  });

  it('lets the agent ask three times, and once more only for the answer', async () => {
    for (const page of [1, 2, 3, 4]) decide({ reads: [{ kind: 'search_products', q: 'zaku', page }] });
    const { last } = await ask({ message: 'Zaku' });
    expect(askedOfAgent().map(({ readsAllowed }) => readsAllowed)).toEqual([true, true, true, false]);
    expect(last.answer).toContain('Mình có thể giúp bạn');
  });

  it('tells only the rules it was asked for, and all of them when it names none it knows', async () => {
    decide({ reads: [{ kind: 'store_policies', topics: ['returns', 'nonsense'] }] });
    decide({ reads: [{ kind: 'store_policies', topics: ['nonsense'] }] });
    decide({ answer: 'Xong.' });
    await ask({ message: 'Quy định trả hàng?' });
    const [some, all] = askedOfAgent().at(-1)!.observations as { data: Record<string, unknown> }[];
    expect(Object.keys(some!.data).toSorted()).toEqual(['contact', 'contactUrl', 'notReadYet', 'returns', 'unknown']);
    expect(some!.data.notReadYet).toContain('hold');
    expect(all!.data).toMatchObject({ hold: expect.any(String) as string, facts: { returnDays: 30 } });
  });

  it('ends when the agent asks for the same again', async () => {
    const reads = [{ kind: 'catalog_filters' }];
    decide({ reads });
    decide({ reads });
    decide({ answer: 'Xong.' });
    const { events } = await ask({ message: 'Có hãng nào?' });
    expect(events.filter(({ step }) => step === 'read')).toHaveLength(1);
    expect(askedOfAgent().map(({ readsAllowed }) => readsAllowed)).toEqual([true, true, false]);
  });
});

describe('what is private', () => {
  it('stays closed to guests, and an unknown read is refused', async () => {
    const reads = [{ kind: 'my_orders' }, { kind: 'my_order', orderId: 1 }, { kind: 'my_wishlist' }, { kind: 'sql' }];
    decide({ reads });
    decide({ answer: 'Bạn cần đăng nhập.' });
    await ask({ message: 'Đơn của tôi?' });
    expect(askedOfAgent()[1]!.observations.map(({ error }) => error)).toEqual([
      ...Array<string>(3).fill('The customer has to sign in for this.'),
      'There is no such read.',
    ]);
  });

  it('is only that of the session, whatever the model asks for', async () => {
    const own = await addOrder(sequelize, [await addProduct(sequelize)], { user_id: CUSTOMER.userId });
    const other = await addOrder(sequelize, [await addProduct(sequelize)], { user_id: 502 });
    decide({
      reads: [
        { kind: 'my_orders', userId: 502 },
        { kind: 'my_order', orderId: other.id },
      ],
    });
    decide({ answer: 'Đơn của bạn đang được chuẩn bị.' });
    const { last } = await ask({ message: 'Đơn của tôi?' }, CUSTOMER);
    const [orders, refused] = askedOfAgent()[1]!.observations;
    // Never the family name in full.
    expect(askedOfAgent()[0]).toMatchObject({ loggedIn: true, customer: { name: 'An N.' } });
    expect(orders!.data).toMatchObject({
      count: 1,
      orders: [
        { id: own.id, status: 'PROCESSING', total: 1_000_000, items: [{ productName: 'RX-78-2', quantity: 1 }] },
      ],
    });
    expect(JSON.stringify(orders)).not.toContain('0900000000');
    expect(refused!.data).toBeUndefined();
    expect(last.sources).toEqual([{ label: 'Đơn hàng của bạn', path: '/order-history' }]);
  });

  it('prices the bag the browser sent', async () => {
    const productId = await addProduct(sequelize, { name: 'HG Leo' });
    decide({ reads: [{ kind: 'cart_quote' }] });
    decide({ answer: 'Giỏ của bạn.' });
    await ask({ message: 'Giỏ của tôi?', cart: [{ productId, quantity: 2 }] });
    expect(lastObservation().data).toMatchObject({
      lines: [{ quantity: 2, lineTotal: 2_000_000, product: { name: 'HG Leo' } }],
      ...{ total: 2_000_000, itemCount: 2, hasIssues: false },
    });
    expect(lastObservation().data).not.toHaveProperty('quote');
  });
});

describe('what the assistant proposes', () => {
  const propose = async (actions: object[], actor?: Parameters<typeof signedInAs>[0]) => {
    decide({ actions, answer: 'Đã thêm vào giỏ!' });
    return (await ask({ message: 'Làm giúp mình' }, actor)).last;
  };

  it('is shown with the data of the shop, and never as something that happened', async () => {
    const productId = await addProduct(sequelize);
    const add = { kind: 'cart_add', productId, quantity: 1, path: null, returnItems: null };
    const { actions, answer } = await propose([add]);
    expect(actions).toMatchObject([{ kind: 'cart_add', productId, quantity: 1, product: { id: productId } }]);
    expect(answer).toContain(PENDING);
    expect(answer).not.toContain(DROPPED);
  });

  it('is left out when the shop does not know it or the address is not ours', async () => {
    const { actions, answer } = await propose([
      { kind: 'cart_add', productId: 999_999, quantity: 1 },
      { kind: 'navigate', path: 'https://evil.example' },
      { kind: 'delete_everything' },
    ]);
    expect(actions).toEqual([]);
    expect(answer).toContain(DROPPED);
    expect(answer).not.toContain(PENDING);
  });

  it('cancels only an own order that is still being prepared', async () => {
    const products = [await addProduct(sequelize)];
    const own = await addOrder(sequelize, products, { user_id: CUSTOMER.userId });
    const sent = await addOrder(sequelize, products, { user_id: CUSTOMER.userId, status: 'SHIPPED' });
    const other = await addOrder(sequelize, products, { user_id: 502 });
    const cancel = [own, sent, other].map(({ id }) => ({ kind: 'cancel_order', orderId: id }));
    expect((await propose(cancel, CUSTOMER)).actions).toMatchObject([{ orderId: own.id, orderTotalVnd: 1_000_000 }]);
    expect((await propose(cancel)).actions).toEqual([]);
  });

  it('returns only what can still be returned', async () => {
    const { id: orderId, lineIds } = await addOrder(sequelize, [await addProduct(sequelize)], {
      ...{ user_id: CUSTOMER.userId, status: 'DELIVERED', delivered_at: new Date() },
    });
    const returnOf = (quantity: number) => ({
      ...{ kind: 'return_request', orderId },
      returnItems: [{ orderItemId: lineIds[0], quantity, reason: 'defective' }],
    });
    const { actions } = await propose([returnOf(2), returnOf(1)], CUSTOMER);
    expect(actions).toMatchObject([
      { returnLines: [{ orderItemId: lineIds[0], name: 'RX-78-2', maxQuantity: 1 }], returnItems: [{ quantity: 1 }] },
    ]);
  });

  it('offers a review only to who received the product, and removes only own wishes', async () => {
    const [bought, never] = [await addProduct(sequelize), await addProduct(sequelize)];
    await addOrder(sequelize, [bought], { user_id: 503, status: 'DELIVERED', delivered_at: new Date() });
    const times = { created_at: new Date(), updated_at: new Date() };
    const wish = (userId: number) =>
      insertRow(sequelize, 'engagement.wishlist_item', { user_id: userId, product_id: bought, ...times });
    const [own, other] = [await wish(503), await wish(504)];
    const { actions } = await propose(
      [
        { kind: 'review', productId: bought },
        { kind: 'review', productId: never },
        { kind: 'wishlist_remove', wishlistItemId: own },
        { kind: 'wishlist_remove', wishlistItemId: other },
      ],
      { userId: 503, role: 'USER' },
    );
    expect(actions).toMatchObject([{ productId: bought }, { wishlistItemId: own }]);
  });
});

describe('the numbers of an answer', () => {
  const POLICIES = { reads: [{ kind: 'store_policies', topics: ['returns'] }] };
  const WRONG = 'Shop nhận trả hàng. Bạn có 45 ngày để yêu cầu.';
  const checks = async () =>
    (
      await sequelize.query<{ check: string | null }>(
        'SELECT number_check AS "check" FROM agent_gateway.assistant_answer ORDER BY id',
        { type: QueryTypes.SELECT },
      )
    ).map(({ check }) => check);
  beforeEach(() => sequelize.query('TRUNCATE agent_gateway.assistant_answer'));

  it('are those of the shop: a wrong one is written again, and nobody sees it', async () => {
    decide(POLICIES);
    decide(
      { answer: WRONG, tier: 'fast' },
      { event: 'custom', data: { type: 'answer', delta: 'Shop nhận trả hàng. Bạn có 4' } },
      { event: 'custom', data: { type: 'answer', delta: '5 ngày để yêu cầu.' } },
    );
    decide({ answer: 'Bạn có 30 ngày để yêu cầu.', tier: 'fast' });
    const { events, last } = await ask({ message: 'Trả hàng thế nào?' });
    expect(last.answer).toBe('Bạn có 30 ngày để yêu cầu.');
    expect(events.map(({ delta = '' }) => delta).join('')).not.toContain('4');
    expect(events.map(({ type }) => type)).toContain('restart');
    expect(askedOfAgent().at(-1)).toMatchObject({ readsAllowed: false, wrongNumbers: ['45 ngày'] });
    expect(await checks()).toEqual(['corrected']);
  });

  it('leave with their sentences when the agent insists, or cannot be asked again', async () => {
    decide(POLICIES);
    decide({ answer: WRONG, tier: 'large' });
    decide({ answer: `${WRONG} Tổng 2.399.000đ.`, tier: 'large' });
    expect((await ask({ message: 'Trả hàng ra sao?' })).last.answer).toBe('Shop nhận trả hàng.');
    decide(POLICIES);
    decide({ answer: WRONG, tier: 'fast' });
    agent.run({ event: 'error', data: {} });
    expect((await ask({ message: 'Đổi trả ra sao?' })).last.answer).toBe('Shop nhận trả hàng.');
    decide({ answer: 'Bạn có 45 ngày.', tier: 'fast' });
    decide({ answer: 'Bạn có 45 ngày.', tier: 'fast' });
    expect((await ask({ message: 'Bao lâu?' })).last.answer).toContain('Mình có thể giúp bạn tìm mô hình');
    expect(await checks()).toEqual(['shortened', 'shortened', 'shortened']);
  });

  it('are no pages that the shop does not have', async () => {
    decide(POLICIES);
    decide({ answer: 'Shop nhận trả hàng. Xem /chinh-sach.', tier: 'fast' });
    decide({ answer: 'Shop nhận trả hàng. Xem /order-history.', tier: 'fast' });
    expect((await ask({ message: 'Xem quy định ở đâu?' })).last.answer).toBe('Shop nhận trả hàng. Xem /order-history.');
    expect(askedOfAgent().at(-1)).toMatchObject({ wrongNumbers: ['/chinh-sach'] });
  });

  it('may be those the customer wrote, and never those the agent searched for', async () => {
    decide({ reads: [{ kind: 'search_products', q: 'zaku', maxPrice: 730_000 }] });
    decide({ answer: 'Dưới 500.000 ₫ chưa có mẫu nào.', tier: 'fast' });
    expect((await ask({ message: 'Zaku tầm 500 có không?' })).last.answer).toBe('Dưới 500.000 ₫ chưa có mẫu nào.');
    decide({ reads: [{ kind: 'search_products', q: 'zaku', maxPrice: 730_000 }] });
    decide({ answer: 'Dưới 730.000 ₫ chưa có mẫu nào.', tier: 'fast' });
    decide({ answer: 'Chưa có mẫu nào.', tier: 'fast' });
    expect((await ask({ message: 'Zaku rẻ có không?' })).last.answer).toBe('Chưa có mẫu nào.');
    expect(await checks()).toEqual([null, 'corrected']);
  });
});

describe('the cost and the failures', () => {
  it('answers the first question of guests about the policies once, but never shares a price', async () => {
    decide({ reads: [{ kind: 'store_policies' }] });
    decide({ answer: 'Đặt cọc trước khi giao.' });
    await ask({ message: 'Chính sách đặt cọc?' });
    const again = await ask({ message: 'chính  sách ĐẶT cọc' });
    expect(again.events.map(({ type, step }) => step ?? type)).toEqual(['cached', 'reply']);
    expect(again.last.answer).toBe('Đặt cọc trước khi giao.');
    expect(agent.received).toHaveLength(2);

    await addProduct(sequelize, { name: 'Kampfer' });
    for (let time = 0; time < 2; time++) {
      agent.reset();
      decide({ reads: [{ kind: 'search_products', q: 'kampfer' }] });
      decide({ answer: 'Có một mẫu.' });
      await ask({ message: 'Có Kampfer không?' });
      expect(agent.received).toHaveLength(2);
    }
  });

  it('tells the customer and the shop when the agent fails, without the details', async () => {
    agent.run({ event: 'error', data: { message: 'secret stack' } });
    const { last } = await ask({ message: 'Hỏng' });
    expect(last).toMatchObject({ type: 'error', code: 'unavailable', reason: 'AGENT_UNAVAILABLE' });
    expect(JSON.stringify(last)).not.toContain('secret');
    await vi.waitFor(async () => {
      const rows = await sequelize.query('SELECT 1 FROM audit.incident WHERE reference_code = :reference', {
        replacements: { reference: last.reference },
        type: QueryTypes.SELECT,
      });
      expect(rows).toHaveLength(1);
    });
  });

  it('refuses a question that is empty or too long', async () => {
    for (const message of [' ', 'a'.repeat(3001)]) expect((await send({ message })).status).toBe(400);
    expect(agent.received).toEqual([]);
  });

  it('answers one question of a visitor at a time, and stops when the visitor leaves', async () => {
    const closed = agent.closedStreams();
    const body = JSON.stringify({ message: 'Câu hỏi dài' });
    if (!app.getHttpServer().listening) await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;
    const waiting = httpRequest({
      ...{ port, host: '127.0.0.1', path: '/api/v1/assistant/chat', method: 'POST' },
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    });
    waiting.on('error', () => undefined).end(body);
    await vi.waitFor(() => {
      expect(agent.received).toHaveLength(1);
    });
    const busy = await send({ message: 'Nữa' });
    expect(busy.status).toBe(429);
    expect(busy.headers['retry-after']).toBe('5');
    expect(busy.body).toMatchObject({ reason: 'ASSISTANT_BUSY' });
    waiting.destroy();
    await vi.waitFor(() => {
      expect(agent.closedStreams()).toBe(closed + 1);
    });
    decide({ answer: 'Chào lại.' });
    await vi.waitFor(async () => {
      expect((await send({ message: 'Còn đó không?' })).status).toBe(200);
    });
  });
});
