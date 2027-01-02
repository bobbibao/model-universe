import { randomUUID } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MAILER } from '#common/application/mailer.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { orderCancelledEvent, orderDeliveredEvent, orderPlacedEvent } from '#events/orders.events.js';
import { paymentConfirmedEvent } from '#events/payments.events.js';
import {
  refundCompletedEvent,
  refundDecidedEvent,
  refundNeedsAttentionEvent,
  refundRequestedEvent,
} from '#events/refunds.events.js';
import {
  meetingChangeRequestedEvent,
  meetingConfirmedEvent,
  orderHandedOverEvent,
  shipmentMovedEvent,
  waybillBookedEvent,
} from '#events/shipping.events.js';
import { CHAT_NOTIFIER } from '#modules/operations/notifications/application/deliveries/chat-notifier.interface.js';
import { AnnounceMeetingChangeHandler } from '#modules/operations/notifications/application/announcements/meetings/announce-meeting-change.handler.js';
import { AnnounceMeetingConfirmedHandler } from '#modules/operations/notifications/application/announcements/meetings/announce-meeting-confirmed.handler.js';
import { AnnounceOrderHandedOverHandler } from '#modules/operations/notifications/application/announcements/shipping/announce-order-handed-over.handler.js';
import { AnnounceOrderCancelledHandler } from '#modules/operations/notifications/application/announcements/orders/announce-order-cancelled.handler.js';
import { AnnounceOrderPlacedHandler } from '#modules/operations/notifications/application/announcements/orders/announce-order-placed.handler.js';
import { AnnounceOrderDeliveredHandler } from '#modules/operations/notifications/application/announcements/shipping/announce-order-delivered.handler.js';
import { AnnouncePaymentConfirmedHandler } from '#modules/operations/notifications/application/announcements/payments/announce-payment-confirmed.handler.js';
import { AnnounceRefundCompletedHandler } from '#modules/operations/notifications/application/announcements/refunds/announce-refund-completed.handler.js';
import { AnnounceRefundDecidedHandler } from '#modules/operations/notifications/application/announcements/refunds/announce-refund-decided.handler.js';
import { AnnounceRefundNeedsAttentionHandler } from '#modules/operations/notifications/application/announcements/refunds/announce-refund-needs-attention.handler.js';
import { AnnounceRefundRequestedHandler } from '#modules/operations/notifications/application/announcements/refunds/announce-refund-requested.handler.js';
import { AnnounceShipmentMovedHandler } from '#modules/operations/notifications/application/announcements/shipping/announce-shipment-moved.handler.js';
import { AnnounceWaybillBookedHandler } from '#modules/operations/notifications/application/announcements/shipping/announce-waybill-booked.handler.js';
import { NotificationsFacade } from '#modules/operations/notifications/index.js';
import {
  type IAlert,
  type ICustomerNotice,
  NoticesService,
} from '#modules/operations/notifications/application/notices/notices.service.js';
import { FakeChatNotifier } from '#test/fakes/fake-chat.notifier.js';
import { FakeMailer } from '#test/fakes/fake-mailer.js';
import { addOrder, addWaybill } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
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
              notifications.admin_alert_seen,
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

  it('counts what is unread, filters by it and marks everything of one customer as read', async () => {
    await notify();
    await notify();
    await notify();
    await notify({ customerUserId: 2 });
    await sequelize.query(
      `UPDATE notifications.commerce_notification SET available_at = now() + interval '1 day' WHERE id = 3`,
    );
    await put('notifications/1/read', customer).expect(200);
    const page = async (query: string, actor = customer) =>
      (await get(`notifications?${query}`, actor).expect(200)).body as IPageBody;
    expect(await page('perPage=1')).toMatchObject({ total: 2, unreadCount: 1 });
    expect(await page('isRead=false')).toMatchObject({ items: [{ id: 2 }], total: 1, unreadCount: 1 });
    expect(await page('isRead=true')).toMatchObject({ items: [{ id: 1 }], total: 1, unreadCount: 1 });

    await http().put('/api/v1/notifications/read').expect(401);
    await put('notifications/read', customer).expect(204);
    await put('notifications/read', customer).expect(204);
    expect(await page('')).toMatchObject({ total: 2, unreadCount: 0 });
    expect(await page('', stranger)).toMatchObject({ total: 1, unreadCount: 1 });
    // What comes later is new.
    await sequelize.query('UPDATE notifications.commerce_notification SET available_at = now() WHERE id = 3');
    expect(await page('')).toMatchObject({ total: 3, unreadCount: 1 });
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

  it('sends nothing to an address of nobody, which the copy for staging gives to real customers', async () => {
    await sequelize.query(`UPDATE identity."user" SET email = email || '.invalid' WHERE id = 1`);
    await notify();
    await sendDue();
    await sequelize.query(`UPDATE identity."user" SET email = replace(email, '.invalid', '') WHERE id = 1`);
    expect(mailer.sent).toEqual([]);
    expect(await statuses()).toEqual(['email skipped']);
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

  it('closes an alert by itself once its work is done, and says where each is done', async () => {
    const { id: orderId } = await addOrder(sequelize, []);
    const contactId = await insertRow(sequelize, 'engagement.contact_message', {
      ...{ name: 'Lan', email: 'khach@test.example', message: '-', created_at: new Date(), updated_at: new Date() },
    });
    await alert({ orderId, dedupeKey: `order:${orderId}:placed-alert` });
    await alert({ kind: 'contact_received', dedupeKey: `contact:${contactId}` });
    await alert({ kind: 'partner_listing_submitted', dedupeKey: 'partner:77:applied:1' });
    const open = async (query: object = {}) =>
      (
        await request(app.getHttpServer())
          .get('/api/v1/admin/notifications/alerts')
          .query({ status: 'open', ...query })
          .set(staff)
          .expect(200)
      ).body as { items: { page: string; topic: string }[]; openCounts: object };

    const { items, openCounts } = await open();
    expect(items.map(({ page, topic }) => [page, topic])).toEqual([
      ['partners/77', 'requests'],
      ['contacts', 'requests'],
      [`orders/${orderId}`, 'orders'],
    ]);
    expect(openCounts).toEqual({ orders: 1, shipping: 0, payments: 0, requests: 2, system: 0 });
    expect((await open({ topic: 'orders' })).items).toHaveLength(1);

    await sequelize.query(
      `UPDATE orders."order" SET confirmed_at = now(); UPDATE engagement.contact_message SET status = 'HANDLED'`,
    );
    // Somebody it asks about, whom nobody decided: it stays.
    expect((await open()).items.map(({ page }) => page)).toEqual(['partners/77']);
    const settled = await request(app.getHttpServer())
      .get('/api/v1/admin/notifications/alerts')
      .query({ status: 'resolved' })
      .set(staff)
      .expect(200);
    expect(settled.body).toMatchObject({ items: [{ resolvedByUserId: null }, { resolvedByUserId: null }] });
  });

  it('keeps an alert about new evidence until the shop answers the complaint', async () => {
    const { id: orderId } = await addOrder(sequelize, [], { user_id: 1 });
    const id = await insertRow(sequelize, 'returns.return_request', {
      ...{ order_id: orderId, user_id: 1, resolution_status: 'pending' },
      ...{ created_at: new Date(), updated_at: new Date() },
    });
    for (const step of ['requested', 'evidence:1'])
      await alert({ kind: 'return_requested', orderId, dedupeKey: `return:${id}:${step}` });
    const openAfter = async (change: string) => {
      await sequelize.query(`UPDATE returns.return_request SET ${change} WHERE id = ${id}`);
      return (await items('admin/notifications/alerts?status=open')).length;
    };
    expect(await openAfter('confirmed_at = now()')).toBe(2);
    expect(await openAfter(`resolution_status = 'offered'`)).toBe(0);
  });

  it('keeps the alert about a cancelled order until all of its money went back', async () => {
    const order = { status: 'CANCELLED', prepaid_vnd: 500_000, cancellation_fee_vnd: 50_000 };
    const { id: orderId } = await addOrder(sequelize, [], order);
    await alert({ kind: 'refund_due', orderId, dedupeKey: `order:${orderId}:refund-due` });
    const openAfterRefund = async (amountVnd: number) => {
      await insertRow(sequelize, 'refunds.money_operation', {
        ...{ purpose: 'purchase_refund', entity_id: orderId, amount_vnd: amountVnd, requested_by_user_id: 1 },
        ...{ request_key: `part-${amountVnd}`, request_digest: '-', status: 'completed', details: '{}' },
        ...{ created_at: new Date(), updated_at: new Date() },
      });
      return (await items('admin/notifications/alerts?status=open')).length;
    };
    expect(await openAfterRefund(200_000)).toBe(1);
    expect(await openAfterRefund(250_000)).toBe(0);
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

describe('who got a message', () => {
  const recipientsOf = (page: { readonly deliveries: object[] }[]) =>
    page.map(({ deliveries: sent }) => (sent as { recipient: string | null }[]).map(({ recipient }) => recipient));

  it('names the address and the Telegram group for an admin, and nobody for staff', async () => {
    await alert({ orderId: 5 });
    // Not sent yet: the group that will get it.
    expect(recipientsOf(await items('admin/notifications/alerts'))).toEqual([['Shop', 'admin@test.example']]);
    await sendDue();
    expect(recipientsOf(await items('admin/notifications/alerts'))).toEqual([['Nhóm -1', 'admin@test.example']]);
    expect(recipientsOf(await items('admin/notifications/alerts', staff))).toEqual([[null, null]]);
    const { body } = await get('admin/notifications/orders/5').expect(200);
    expect(recipientsOf((body as { alerts: { deliveries: object[] }[] }).alerts)).toEqual([
      ['Nhóm -1', 'admin@test.example'],
    ]);
  });

  it('goes on naming the group that took a message after the topic moved to another one', async () => {
    await alert({ kind: 'system_error' });
    await sendDue();
    await sequelize.query(
      `INSERT INTO notifications.telegram_group (topic, chat_id, title, linked_at) VALUES ('system', '-7', 'Kỹ thuật', now())`,
    );
    await alert({ kind: 'system_error' });
    expect(recipientsOf(await items('admin/notifications/alerts'))).toEqual([['Kỹ thuật'], ['Nhóm -1']]);
  });

  it('names nobody while no group is connected', async () => {
    await sequelize.query('TRUNCATE notifications.telegram_group');
    await alert({ kind: 'system_error' });
    await sendDue();
    const { body } = await get('admin/notifications/deliveries').expect(200);
    expect(body).toMatchObject({ items: [{ channel: 'telegram', recipient: null, status: 'skipped' }] });
    const retried = await put('admin/notifications/deliveries/1/retry').expect(200);
    expect(retried.body).toMatchObject({ recipient: null, status: 'pending' });
  });
});

describe('Telegram groups', () => {
  const group = (chatId: string) => ({ chatId, title: 'Nhóm' });
  const STAFF_PERSON = 11;
  const OUTSIDER = 12;
  const link = () => app.get(NotificationsFacade).linkTelegramGroups();
  const linked = async () =>
    (
      await sequelize.query<{ topic: string; chat_id: string }>(
        'SELECT topic, chat_id FROM notifications.telegram_group ORDER BY topic',
        { type: QueryTypes.SELECT },
      )
    ).map(({ topic, chat_id: chatId }) => `${topic} ${chatId}`);
  beforeEach(() => {
    chat.members.clear();
    chat.members.add(`-1:${STAFF_PERSON}`);
  });

  it('sends a topic to the group that asked for it, and the others to the main one', async () => {
    chat.updates = [
      { id: 1, group: group('-7'), senderId: STAFF_PERSON, text: '/ketnoi@shop_bot thanhtoan' },
      { id: 2, group: group('-8'), senderId: STAFF_PERSON, text: '/ketnoi' },
      { id: 3, group: null, senderId: STAFF_PERSON, text: '/ketnoi donhang' },
      { id: 4, group: group('-9'), senderId: STAFF_PERSON, text: 'chào' },
    ];
    await link();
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
      { id: 1, group: group('-5'), senderId: STAFF_PERSON, text: '' },
      { id: 2, group: group('-6'), senderId: STAFF_PERSON, text: 'chào' },
    ];
    await link();
    expect(chat.sent.map(({ chatId }) => chatId)).toEqual(['-5']);
  });

  it('lets only members of the main group connect or move a topic, and answers nobody else', async () => {
    chat.updates = [{ id: 1, group: group('-7'), senderId: STAFF_PERSON, text: '/ketnoi donhang' }];
    await link();
    chat.sent.length = 0;
    // Being in the group of a topic is not enough.
    chat.members.add(`-7:${OUTSIDER}`);
    chat.updates = [
      { id: 2, group: group('-66'), senderId: OUTSIDER, text: '/ketnoi donhang' },
      { id: 3, group: group('-66'), senderId: OUTSIDER, text: '/ketnoi thanhtoan' },
      { id: 4, group: group('-66'), senderId: OUTSIDER, text: '/ketnoi' },
      { id: 5, group: group('-66'), senderId: null, text: '/ketnoi donhang' },
    ];
    await link();
    expect(chat.sent).toEqual([]);
    expect(chat.updates).toEqual([]);
    expect(await linked()).toEqual(['main -1', 'orders -7']);
  });

  it('connects nothing while Telegram does not say who somebody is', async () => {
    chat.isFailing = true;
    chat.updates = [{ id: 1, group: group('-7'), senderId: STAFF_PERSON, text: '/ketnoi donhang' }];
    await link();
    expect(await linked()).toEqual(['main -1']);
  });

  it('lets anybody connect the first group, and then only its members the next ones', async () => {
    await sequelize.query('TRUNCATE notifications.telegram_group');
    chat.members.clear();
    chat.members.add(`-5:${STAFF_PERSON}`);
    chat.updates = [
      { id: 1, group: group('-5'), senderId: STAFF_PERSON, text: '/ketnoi donhang' },
      { id: 2, group: group('-66'), senderId: OUTSIDER, text: '/ketnoi thanhtoan' },
      { id: 3, group: group('-6'), senderId: STAFF_PERSON, text: '/ketnoi vanchuyen' },
    ];
    await link();
    expect(await linked()).toEqual(['orders -5', 'shipping -6']);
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

  it('confirms a deposit once, and not when it arrived with the order', async () => {
    const orderId = await order({ fulfillment_method: 'COURIER_COD', prepaid_vnd: 200_000 });
    const receipt = {
      orderId,
      kind: 'receipt',
      amountVnd: 200_000,
      receivedVnd: 200_000,
      isSettled: false,
      externalReference: 'FT1',
      verifiedBy: 'payos',
    } as const;
    const handler = app.get(AnnouncePaymentConfirmedHandler);
    await handler.handle(event(paymentConfirmedEvent.of({ ...receipt, isAtPlacement: true })));
    await handler.handle(event(paymentConfirmedEvent.of({ ...receipt, kind: 'topup' })));
    expect(await deliveries()).toEqual([]);
    const paid = event(paymentConfirmedEvent.of(receipt));
    await handler.handle(paid);
    await handler.handle(paid);
    expect(await items('notifications', customer)).toMatchObject([{ kind: 'order_cod_deposit' }]);
    expect(await items('admin/notifications/alerts')).toMatchObject([{ kind: 'cod_order_deposited', orderId }]);
  });

  it('follows a refund for the customer who owns the money', async () => {
    const orderId = await order({ status: 'CANCELLED', prepaid_vnd: 200_000 });
    const refund = { refundId: 3, purpose: 'purchase_refund', entityId: orderId, amountVnd: 200_000 } as const;
    await app
      .get(AnnounceRefundRequestedHandler)
      .handle(event(refundRequestedEvent.of({ ...refund, isByCustomer: true })));
    await app.get(AnnounceRefundDecidedHandler).handle(event(refundDecidedEvent.of({ ...refund, isApproved: true })));
    const failed = refundNeedsAttentionEvent.of({ ...refund, problem: 'payout_failed', detail: 'FAILED' });
    await app.get(AnnounceRefundNeedsAttentionHandler).handle(event(failed));
    const done = refundCompletedEvent.of({ ...refund, externalReference: 'FT2', verifiedBy: 'payos_signed_api' });
    await app.get(AnnounceRefundCompletedHandler).handle(event(done));
    const told = (await items('notifications', customer)) as unknown as { details: { status: string } }[];
    expect(told.map(({ details }) => details.status)).toEqual(['completed', 'rejected', 'approved', 'requested']);
    expect(await items('notifications', stranger)).toEqual([]);
    expect(await items('admin/notifications/alerts')).toMatchObject([
      { title: 'Lệnh hoàn tiền payOS thất bại' },
      { title: 'Khách đã gửi tài khoản nhận hoàn' },
    ]);
  });

  it('follows a parcel, but not a waybill the shop cancels', async () => {
    const orderId = await order({ fulfillment_method: 'COURIER_COD' });
    const shipmentId = await addWaybill(sequelize, orderId);
    await app.get(AnnounceWaybillBookedHandler).handle(event(waybillBookedEvent.of({ orderId, shipmentId })));
    const move = (status: 'CANCELLED' | 'OUT_FOR_DELIVERY' | 'DELIVERY_FAILED') =>
      app
        .get(AnnounceShipmentMovedHandler)
        .handle(event(shipmentMovedEvent.of({ orderId, shipmentId, status, reason: null })));
    // The courier can try twice.
    await move('OUT_FOR_DELIVERY');
    await move('DELIVERY_FAILED');
    await move('OUT_FOR_DELIVERY');
    await move('CANCELLED');
    expect((await items('notifications', customer)).map((told) => (told as unknown as { kind: string }).kind)).toEqual([
      'order_shipment_out_for_delivery',
      'order_shipment_failed',
      'order_shipment_out_for_delivery',
      'order_shipment_created',
    ]);
    // An order with a parcel gets no second message about its delivery.
    await app.get(AnnounceOrderDeliveredHandler).handle(event(orderDeliveredEvent.of({ orderId })));
    expect(await items('notifications', customer)).toHaveLength(4);
  });

  it('follows an order the customer collects', async () => {
    const orderId = await order({ fulfillment_method: 'DIRECT_MEETING', prepaid_vnd: 200_000 });
    const change = meetingChangeRequestedEvent.of({ orderId, date: '2026-12-30', slot: '09-12' });
    await app.get(AnnounceMeetingChangeHandler).handle(event(change));
    const visit = { orderId, address: '12 Lê Lợi', at: '2026-12-30T02:00:00.000Z' };
    await app.get(AnnounceMeetingConfirmedHandler).handle(event(meetingConfirmedEvent.of(visit)));
    const paid = orderHandedOverEvent.of({ orderId, balanceVnd: 800_000, paymentMethod: 'cash' });
    await app.get(AnnounceOrderHandedOverHandler).handle(event(paid));
    expect(await items('admin/notifications/alerts')).toMatchObject([
      { kind: 'shipment_progress', content: expect.stringContaining('Thu tại chỗ: 800.000 ₫ (tiền mặt)') as string },
      { kind: 'meeting_change_requested', content: expect.stringContaining('2026-12-30 (09h–12h)') as string },
    ]);
    expect(await items('notifications', customer)).toMatchObject([
      { kind: 'order_handover_completed' },
      { kind: 'order_meeting_confirmed', details: { remainingVnd: 800_000 } },
    ]);
    await sendDue();
    const invitation = mailer.sent.find(({ subject }) => subject.startsWith('Xác nhận lịch'));
    expect(invitation?.html).toContain('09:00 30/12/2026');
  });

  it('reminds of an order nobody confirmed after an hour and again after a day', async () => {
    const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
    const ready = { fulfillment_method: 'COURIER_COD', prepaid_vnd: 200_000 };
    await sequelize.query('UPDATE orders."order" SET confirmed_at = now() WHERE confirmed_at IS NULL');
    const late = await order({ ...ready, created_at: hoursAgo(2.5) });
    await order({ ...ready, created_at: hoursAgo(0.5) });
    await order({ ...ready, created_at: hoursAgo(5), prepaid_vnd: 0 });
    await order({ ...ready, created_at: hoursAgo(5), confirmed_at: new Date() });
    await order({ ...ready, created_at: hoursAgo(5), cancel_request: '{"status":"PENDING"}' });
    const remind = () => app.get(NotificationsFacade).remind();
    await Promise.all([remind(), remind()]);
    expect(await items('admin/notifications/alerts')).toMatchObject([
      { orderId: late, title: `Đơn #MU${late} chờ xác nhận 2 giờ` },
    ]);
    await sequelize.query(`UPDATE orders."order" SET created_at = now() - interval '49 hours' WHERE id = ${late}`);
    await remind();
    await remind();
    expect(await items('admin/notifications/alerts')).toMatchObject([
      { title: `Đơn #MU${late} chờ xác nhận 2 ngày` },
      { title: `Đơn #MU${late} chờ xác nhận 2 giờ` },
    ]);
  });
});
