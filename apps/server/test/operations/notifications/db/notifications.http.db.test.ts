import { randomUUID } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MAILER } from '#common/application/mailer.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { orderCancelledEvent, orderPlacedEvent } from '#events/orders.events.js';
import { CHAT_NOTIFIER } from '#modules/operations/notifications/chat-notifier.interface.js';
import { AnnounceOrderCancelledHandler } from '#modules/operations/notifications/event-handlers/announce-order-cancelled.handler.js';
import { AnnounceOrderPlacedHandler } from '#modules/operations/notifications/event-handlers/announce-order-placed.handler.js';
import { NotificationsFacade } from '#modules/operations/notifications/index.js';
import {
  type IAlert,
  type ICustomerNotice,
  NoticesService,
} from '#modules/operations/notifications/notices.service.js';
import { FakeChatNotifier } from '#test/fakes/fake-chat.notifier.js';
import { FakeMailer } from '#test/fakes/fake-mailer.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const stranger = signedInAs({ userId: 2, role: 'USER' });
const staff = signedInAs({ userId: 8, role: 'STAFF' });
const admin = signedInAs({ userId: 9, role: 'ADMIN' });

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
let mailer: FakeMailer;
let chat: FakeChatNotifier;
beforeAll(async () => {
  mailer = new FakeMailer();
  chat = new FakeChatNotifier();
  app = await startApi({
    override: (builder) =>
      builder.overrideProvider(MAILER).useValue(mailer).overrideProvider(CHAT_NOTIFIER).useValue(chat),
  });
  app.useLogger(false);
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, role, is_active, created_at, updated_at)
     VALUES (1, 'khach@test.example', '-', 'Lan', 'Trần', 'USER', true, now(), now()),
            (2, 'khac@test.example', '-', 'Minh', 'Lê', 'USER', true, now(), now()),
            (8, 'nhanvien@test.example', '-', 'Hà', 'Vũ', 'STAFF', true, now(), now()),
            (9, 'admin@test.example', '-', 'Bảo', 'Lê', 'ADMIN', true, now(), now()),
            (10, 'nghi@test.example', '-', 'An', 'Lê', 'ADMIN', false, now(), now())`,
  );
});
afterAll(() => app.close());
beforeEach(async () => {
  await sequelize.query(
    `TRUNCATE notifications.notification_delivery, notifications.commerce_notification, notifications.admin_alert,
              notifications.admin_notification, notifications.telegram_group RESTART IDENTITY`,
  );
  await sequelize.query(
    `INSERT INTO notifications.telegram_group (topic, chat_id, title, linked_at) VALUES ('main', '-1', 'Shop', now())`,
  );
  mailer.sent.length = 0;
  chat.sent.length = 0;
  chat.updates = [];
  mailer.isFailing = chat.isFailing = false;
  mailer.hasServer = chat.hasBot = true;
});

const inTransaction: IUnitOfWork['run'] = (work) => app.get<IUnitOfWork>(UNIT_OF_WORK).run(work);
const alert = (changes: Partial<IAlert> = {}): Promise<void> =>
  inTransaction((transaction) =>
    app.get(NoticesService).alertAdmins(
      {
        kind: 'order_placed',
        orderId: null,
        dedupeKey: randomUUID(),
        title: 'Đơn mới',
        lines: ['Khách: Lan'],
        ...changes,
      },
      transaction,
    ),
  );
const notify = (changes: Partial<ICustomerNotice> = {}): Promise<void> =>
  inTransaction((transaction) =>
    app.get(NoticesService).notifyCustomer(
      {
        customerUserId: 1,
        kind: 'order_confirmed',
        entityId: 5,
        dedupeKey: randomUUID(),
        details: { orderCode: 'MU5' },
        email: { subject: 'Xác nhận đơn hàng', html: '<html></html>', mailbox: 'orders' },
        ...changes,
      },
      transaction,
    ),
  );
const notice = (dedupeKey: string | null = null) =>
  inTransaction((transaction) =>
    app
      .get(NotificationsFacade)
      .noticeAdmins({ subject: 'Agent', message: 'Đã dừng', severity: 'warning', dedupeKey }, transaction),
  );
const sendDue = () => app.get(NotificationsFacade).sendDue();
/** As if the wait for the next attempt was over. */
const letTimePass = () => sequelize.query(`UPDATE notifications.notification_delivery SET scheduled_at = now()`);
const deliveries = () =>
  sequelize.query<{ id: number; channel: string; status: string; attempt_count: number; last_error: string | null }>(
    'SELECT id, channel, status, attempt_count, last_error FROM notifications.notification_delivery ORDER BY id',
    { type: QueryTypes.SELECT },
  );
const statuses = async () => (await deliveries()).map(({ channel, status }) => `${channel} ${status}`);

const http = () => request(app.getHttpServer());
const get = (path: string, actor = admin) => http().get(`/api/v1/${path}`).set(actor);
const put = (path: string, actor = admin) =>
  http().put(`/api/v1/${path}`).set(actor).set('Idempotency-Key', randomUUID());
interface IPageBody {
  readonly items: { readonly id: number; readonly deliveries: object[]; readonly status: string }[];
  readonly total: number;
}
const items = async (path: string, actor = admin) => ((await get(path, actor).expect(200)).body as IPageBody).items;

describe('access', () => {
  it('lets staff read alerts, and only an admin settle them or see who got a message', async () => {
    await alert();
    const read = ['alerts', 'alerts/live', 'orders/5'].map((path) => `/api/v1/admin/notifications/${path}`);
    const manage = ['notices', 'deliveries'].map((path) => `/api/v1/admin/notifications/${path}`);
    for (const path of [...read, ...manage]) {
      await http().get(path).expect(401);
      await http().get(path).set(customer).expect(403);
      await http().get(path).set(admin).expect(200);
    }
    for (const path of read) await http().get(path).set(staff).expect(200);
    for (const path of manage) await http().get(path).set(staff).expect(403);
    for (const path of ['alerts/1/resolution', 'deliveries/1/retry']) {
      await http().put(`/api/v1/admin/notifications/${path}`).expect(401);
      await put(`admin/notifications/${path}`, staff).expect(403);
    }
  });

  it('shows customers their own inbox only', async () => {
    await notify();
    await http().get('/api/v1/notifications').expect(401);
    await http().put('/api/v1/notifications/1/read').expect(401);
    expect(await items('notifications', stranger)).toEqual([]);
    await put('notifications/1/read', stranger).expect(404);
    expect(await items('notifications', customer)).toMatchObject([{ id: 1, kind: 'order_confirmed', readAt: null }]);
    const first = await put('notifications/1/read', customer).expect(200);
    const second = await put('notifications/1/read', customer).expect(200);
    expect(second.body).toEqual(first.body);
  });

  it('hides a notice that is cancelled or not due yet', async () => {
    await notify();
    await notify();
    await sequelize.query(`UPDATE notifications.commerce_notification SET cancelled_at = now() WHERE id = 1`);
    await sequelize.query(
      `UPDATE notifications.commerce_notification SET available_at = now() + interval '1 day' WHERE id = 2`,
    );
    expect(await items('notifications', customer)).toEqual([]);
    await put('notifications/1/read', customer).expect(404);
  });
});

describe('saving', () => {
  it('keeps nothing when the change it reports is rolled back', async () => {
    const failing = inTransaction(async (transaction) => {
      const facts = { kind: 'order_placed', orderId: null, dedupeKey: 'a', title: 'T', lines: [] } as const;
      await app.get(NoticesService).alertAdmins(facts, transaction);
      throw new Error('stop');
    });
    await expect(failing).rejects.toThrow('stop');
    expect(await items('admin/notifications/alerts')).toEqual([]);
    expect(await deliveries()).toEqual([]);
  });

  it('is one notice and one message, however often its cause is reported', async () => {
    await Promise.all(Array.from({ length: 5 }, () => alert({ dedupeKey: 'same' })));
    await Promise.all(Array.from({ length: 5 }, () => notify({ dedupeKey: 'same' })));
    expect((await statuses()).toSorted()).toEqual(['email pending', 'email pending', 'telegram pending']);
  });

  it('emails active admins, but not about routine and technical alerts', async () => {
    await alert({ kind: 'system_error' });
    expect(await statuses()).toEqual(['telegram pending']);
    await alert({ orderId: 5 });
    await sendDue();
    expect(mailer.sent.map(({ to, mailbox }) => [to, mailbox])).toEqual([['admin@test.example', 'orders']]);
  });

  it('writes no email to a customer whose account is closed, or who has none', async () => {
    await sequelize.query('UPDATE identity."user" SET is_active = false WHERE id = 2');
    await notify({ customerUserId: 2 });
    await notify({ customerUserId: null });
    await notify({ email: null });
    expect(await deliveries()).toEqual([]);
  });

  it('keeps every notice about the agent and sends at most 20 a day, each key once', async () => {
    const outcomes = [];
    outcomes.push(await notice('ad:1'), await notice('ad:1'));
    for (let count = 0; count < 22; count += 1) outcomes.push(await notice());
    expect(outcomes.filter((outcome) => outcome === 'sent')).toHaveLength(20);
    expect(outcomes.slice(0, 2)).toEqual(['sent', 'repeated']);
    expect(outcomes.slice(-3)).toEqual(['over_limit', 'over_limit', 'over_limit']);
    expect(((await get('admin/notifications/notices').expect(200)).body as IPageBody).total).toBe(24);
    await sendDue();
    expect(mailer.sent).toHaveLength(20);
    expect(chat.sent).toHaveLength(20);
  });

  it('always tells what the agent stopped by itself', async () => {
    for (let count = 0; count < 20; count += 1) await notice();
    const stopped = { subject: 'S', message: 'M', severity: 'warning', dedupeKey: 'p', isAlwaysSent: true } as const;
    const outcome = inTransaction((transaction) => app.get(NotificationsFacade).noticeAdmins(stopped, transaction));
    expect([await outcome, await notice()]).toEqual(['sent', 'over_limit']);
  });

  it('does not go over the daily limit when notices arrive at once', async () => {
    const outcomes = await Promise.all(Array.from({ length: 25 }, () => notice()));
    expect(outcomes.filter((outcome) => outcome === 'sent')).toHaveLength(20);
  });
});

describe('sending', () => {
  it('never loses a notice when a channel fails, tries again, and sends once in the end', async () => {
    mailer.isFailing = chat.isFailing = true;
    await alert();
    await notice();
    for (let attempt = 1; attempt <= 7; attempt += 1) {
      await sendDue();
      await letTimePass();
    }
    expect((await deliveries()).map((row) => [row.status, row.attempt_count])).toEqual(Array(4).fill(['failed', 5]));
    expect(await items('admin/notifications/alerts')).toMatchObject([
      { status: 'open', deliveries: [{ lastError: 'Telegram did not answer.' }, { status: 'failed' }] },
    ]);
    expect(await items('admin/notifications/notices')).toHaveLength(1);
    mailer.isFailing = chat.isFailing = false;
    await sendDue();
    expect(mailer.sent).toEqual([]);
    for (const { id } of await deliveries()) await put(`admin/notifications/deliveries/${id}/retry`).expect(200);
    await sendDue();
    await sendDue();
    expect([mailer.sent.length, chat.sent.length]).toEqual([2, 2]);
    await put('admin/notifications/deliveries/1/retry').expect(409);
    await put('admin/notifications/deliveries/999/retry').expect(404);
  });

  it('waits before it tries again', async () => {
    chat.isFailing = true;
    await alert({ kind: 'system_error' });
    await sendDue();
    await sendDue();
    expect(await deliveries()).toMatchObject([{ status: 'failed', attempt_count: 1 }]);
  });

  it('keeps the notice when no channel is configured, and sends it on demand later', async () => {
    mailer.hasServer = chat.hasBot = false;
    await alert();
    await sendDue();
    expect(await statuses()).toEqual(['telegram skipped', 'email skipped']);
    expect(await items('admin/notifications/alerts')).toHaveLength(1);
    mailer.hasServer = chat.hasBot = true;
    await letTimePass();
    await sendDue();
    expect(mailer.sent).toEqual([]);
    await put('admin/notifications/deliveries/2/retry').expect(200);
    await sendDue();
    expect(mailer.sent).toHaveLength(1);
  });

  it('sends every message once when two workers run at the same time', async () => {
    for (let count = 0; count < 12; count += 1) await notify();
    await Promise.all([sendDue(), sendDue(), sendDue()]);
    expect(mailer.sent).toHaveLength(12);
    expect(new Set(await statuses())).toEqual(new Set(['email sent']));
  });

  it('takes over the message of a worker that stopped, but not for ever', async () => {
    await notify();
    await notify();
    await sequelize.query(
      `UPDATE notifications.notification_delivery
          SET status = 'sending', attempt_count = CASE id WHEN 1 THEN 1 ELSE 5 END`,
    );
    await sendDue();
    expect(await statuses()).toEqual(['email sent', 'email failed']);
  });
});

describe('the admin site', () => {
  it('settles an alert once and filters by status', async () => {
    await alert();
    await alert();
    const settled = await put('admin/notifications/alerts/1/resolution').expect(200);
    expect(settled.body).toMatchObject({ id: 1, status: 'resolved', resolvedByUserId: 9 });
    await put('admin/notifications/alerts/1/resolution', signedInAs({ userId: 10, role: 'ADMIN' })).expect(200);
    expect(await items('admin/notifications/alerts?status=resolved')).toMatchObject([{ id: 1, resolvedByUserId: 9 }]);
    expect(await items('admin/notifications/alerts?status=open')).toMatchObject([{ id: 2 }]);
    await put('admin/notifications/alerts/99/resolution').expect(404);
  });

  it('pops up only new alerts about orders', async () => {
    const live = async (query = '') =>
      (await get(`admin/notifications/alerts/live${query}`, staff).expect(200)).body as unknown;
    expect(await live()).toEqual({ latestId: 0, alerts: [] });
    await alert();
    expect(await live()).toEqual({ latestId: 1, alerts: [] });
    await alert({ kind: 'payment_problem' });
    await alert({ lines: ['Khách: Minh', 'COD'] });
    await alert({ kind: 'payment_problem' });
    expect(await live('?after=1')).toMatchObject({ latestId: 4, alerts: [{ id: 3, summary: 'Khách: Minh' }] });
    expect(await live('?after=0')).toMatchObject({ alerts: [{ id: 1 }, { id: 3 }] });
  });
});

describe('Telegram groups', () => {
  const group = (chatId: string) => ({ chatId, title: 'Nhóm' });

  it('sends a topic to the group that asked for it, and the others to the main one', async () => {
    chat.updates = [
      { id: 1, group: group('-7'), text: '/ketnoi@shop_bot thanhtoan' },
      { id: 2, group: group('-8'), text: '/ketnoi' },
      { id: 3, group: null, text: '/ketnoi donhang' },
      { id: 4, group: group('-9'), text: 'chào' },
    ];
    await app.get(NotificationsFacade).linkTelegramGroups();
    expect(chat.updates).toEqual([]);
    expect(chat.sent.map(({ chatId }) => chatId)).toEqual(['-7', '-8']);
    chat.sent.length = 0;
    await alert({ kind: 'payment_problem' });
    await alert({ kind: 'system_error' });
    await sendDue();
    expect(chat.sent.map(({ chatId }) => chatId).toSorted()).toEqual(['-1', '-7']);
  });

  it('takes the first group that writes as the main one', async () => {
    await sequelize.query('TRUNCATE notifications.telegram_group');
    await alert({ kind: 'system_error' });
    await sendDue();
    expect(await deliveries()).toMatchObject([{ status: 'skipped', last_error: 'No Telegram group is connected.' }]);
    chat.updates = [
      { id: 1, group: group('-5'), text: '' },
      { id: 2, group: group('-6'), text: 'chào' },
    ];
    await app.get(NotificationsFacade).linkTelegramGroups();
    expect(chat.sent.map(({ chatId }) => chatId)).toEqual(['-5']);
  });
});

describe('orders', () => {
  const order = async (columns: Readonly<Record<string, unknown>> = {}) =>
    (await addOrder(sequelize, [await addProduct(sequelize)], columns)).id;
  const event = <TPayload>({ type, payload }: { type: string; payload: TPayload }) => ({
    id: randomUUID(),
    type,
    occurredAt: new Date(),
    payload,
  });

  it('confirms a new order to the customer and tells staff what to do, once', async () => {
    const orderId = await order({ fulfillment_method: 'COURIER_COD', prepaid_vnd: 200_000 });
    const placed = event(orderPlacedEvent.of({ orderId, customerUserId: 1 }));
    await app.get(AnnounceOrderPlacedHandler).handle(placed);
    await app.get(AnnounceOrderPlacedHandler).handle(placed);
    await app.get(AnnounceOrderPlacedHandler).handle({ ...placed, id: randomUUID() });
    await sendDue();
    expect(mailer.sent.map(({ to }) => to).toSorted()).toEqual(['admin@test.example', 'khach@test.example']);
    const email = mailer.sent.find(({ to }) => to === 'khach@test.example');
    expect(email?.subject).toBe(`Xác nhận đơn hàng #MU${orderId} thành công`);
    expect(email?.html).toContain('Đã nhận cọc 200.000');
    expect(chat.sent[0]?.message.lines).toContain(`Thanh toán: Đã cọc 200.000 ₫, thu COD 800.000 ₫`);
    const messages = (await get(`admin/notifications/orders/${orderId}`, staff).expect(200)).body as object;
    expect(messages).toMatchObject({
      alerts: [{ kind: 'order_placed' }],
      customerNotices: [{ kind: 'order_confirmed', deliveries: [{ status: 'sent' }] }],
    });
    expect(JSON.stringify(messages)).not.toContain('@test.example');
  });

  it('tells about the money of a cancelled order, and nothing to who cancelled an unpaid one', async () => {
    const cancelled = { status: 'CANCELLED', cancel_reason: 'out_of_stock', cancel_note: 'Hết hàng' };
    const paid = await order({ ...cancelled, prepaid_vnd: 200_000, cancelled_by: 'staff', cancelled_at: new Date() });
    const unpaid = await order({ ...cancelled, cancelled_by: 'customer', cancelled_at: new Date() });
    const handler = app.get(AnnounceOrderCancelledHandler);
    await handler.handle(event(orderCancelledEvent.of({ orderId: paid, reason: '-', cancelledBy: 'staff' })));
    await handler.handle(event(orderCancelledEvent.of({ orderId: unpaid, reason: '-', cancelledBy: 'customer' })));
    await sendDue();
    const email = mailer.sent.find(({ to }) => to === 'khach@test.example');
    expect(email?.html).toMatch(/Hết hàng[^]*200\.000/);
    expect(email?.html).toContain('Yêu cầu hoàn tiền');
    expect(await items('admin/notifications/alerts')).toMatchObject([{ kind: 'refund_due', orderId: paid }]);
  });
});
