import { randomUUID } from 'node:crypto';
import { createParser } from 'eventsource-parser';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAILER } from '#common/application/mailer.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotificationsFacade } from '#modules/operations/notifications/index.js';
import {
  type ICustomerNotice,
  NoticesService,
} from '#modules/operations/notifications/application/notices/notices.service.js';
import { PUSH_SENDER } from '#modules/operations/notifications/application/deliveries/push-sender.interface.js';
import { FakeMailer } from '#test/fakes/fake-mailer.js';
import { FakePushSender } from '#test/fakes/fake-push.sender.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const stranger = signedInAs({ userId: 2, role: 'USER' });
const staff = signedInAs({ userId: 8, role: 'STAFF' });

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
const mailer = new FakeMailer();
let push: FakePushSender;
const leaving: AbortController[] = [];

beforeAll(async () => {
  vi.stubEnv('ADMIN_EMAIL', 'bao@test.example');
  push = new FakePushSender();
  app = await startApi({
    override: (builder) =>
      builder.overrideProvider(MAILER).useValue(mailer).overrideProvider(PUSH_SENDER).useValue(push),
  });
  app.useLogger(false);
  sequelize = app.get(Sequelize);
  await sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, role, is_active, created_at, updated_at)
     VALUES (1, 'khach@test.example', '-', 'Lan', 'Trần', 'USER', true, now(), now()),
            (2, 'khac@test.example', '-', 'Minh', 'Lê', 'USER', true, now(), now())`,
  );
  // The first stream reads once more when Redis has taken the subscription. The tests count events after that.
  const { events } = await listen('notifications/stream', stranger);
  await notify('order_confirmed', { customerUserId: 2 });
  await vi.waitFor(() => {
    expect(events.at(-1)?.data).toMatchObject({ unreadCount: 1, notices: [{ kind: 'order_confirmed' }] });
  });
});
afterAll(async () => {
  await app.close();
  vi.unstubAllEnvs();
});
beforeEach(async () => {
  for (const page of leaving.splice(0)) page.abort();
  await sequelize.query(
    `TRUNCATE notifications.notification_delivery, notifications.commerce_notification, notifications.admin_alert,
              notifications.admin_alert_seen, notifications.notification_preference, notifications.push_subscription RESTART IDENTITY`,
  );
  mailer.sent.length = 0;
  push.sent.length = 0;
  push.outcome = 'sent';
  push.applicationKey = 'public-key';
});

const inTransaction: IUnitOfWork['run'] = (work) => app.get<IUnitOfWork>(UNIT_OF_WORK).run(work);
const notify = (kind: string, changes: Partial<ICustomerNotice> = {}): Promise<void> =>
  inTransaction((transaction) =>
    app.get(NoticesService).notifyCustomer(
      {
        ...{ customerUserId: 1, kind, entityId: 5, dedupeKey: randomUUID(), details: {} },
        email: { subject: `Về ${kind}`, html: '<html></html>' },
        ...changes,
      },
      transaction,
    ),
  );
const alertStaff = (title: string): Promise<void> =>
  inTransaction((transaction) =>
    app
      .get(NoticesService)
      .alertAdmins({ kind: 'order_placed', orderId: 5, dedupeKey: title, title, lines: ['Khách: Lan'] }, transaction),
  );

/** Opens a stream as a browser does and keeps what arrives. */
const listen = async (path: string, headers: Record<string, string>) => {
  const page = new AbortController();
  leaving.push(page);
  const address = `${await app.getUrl()}/api/v1/${path}`.replace('[::1]', 'localhost');
  const response = await fetch(address, { headers, signal: page.signal });
  const events: { readonly id: string | undefined; readonly data: Record<string, unknown> }[] = [];
  const parser = createParser({
    onEvent: ({ id, data }) => {
      if (data) events.push({ id, data: JSON.parse(data) as Record<string, unknown> });
    },
  });
  const read = async (): Promise<void> => {
    if (!response.body) return;
    for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) parser.feed(chunk);
  };
  read().catch(() => undefined);
  return { response, events };
};

describe('the live stream of a customer', () => {
  it('starts with the number of unread notices and brings each new one, only of this customer', async () => {
    await notify('order_confirmed');
    const { response, events } = await listen('notifications/stream', customer);
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    await vi.waitFor(() => {
      expect(events).toEqual([{ id: '1', data: { latestId: 1, unreadCount: 1, notices: [] } }]);
    });
    await notify('order_confirmed', { customerUserId: 2 });
    await notify('refund_update');
    await vi.waitFor(() => {
      expect(events[1]).toMatchObject({ id: '3', data: { unreadCount: 2, notices: [{ kind: 'refund_update' }] } });
    });
    expect(events).toHaveLength(2);
  });

  it('goes on after the last notice the browser got', async () => {
    await notify('order_confirmed');
    await notify('refund_update');
    const { events } = await listen('notifications/stream', { ...customer, 'Last-Event-ID': '1' });
    await vi.waitFor(() => {
      expect(events[0]?.data).toMatchObject({ latestId: 2, notices: [{ id: 2 }] });
    });
  });

  it('says nothing about a notice whose change was taken back', async () => {
    const { events } = await listen('notifications/stream', customer);
    await vi.waitFor(() => {
      expect(events).toHaveLength(1);
    });
    const failed = inTransaction(async (transaction) => {
      await app
        .get(NoticesService)
        .notifyCustomer(
          { customerUserId: 1, kind: 'refund_update', entityId: 5, dedupeKey: 'x', details: {}, email: null },
          transaction,
        );
      throw new Error('taken back');
    });
    await expect(failed).rejects.toThrow('taken back');
    await notify('order_confirmed');
    await vi.waitFor(() => {
      expect(events[1]?.data).toMatchObject({ unreadCount: 1, notices: [{ kind: 'order_confirmed' }] });
    });
  });

  it('needs a session, and refuses an eleventh page of the same person', async () => {
    expect((await listen('notifications/stream', {})).response.status).toBe(401);
    const pages = await Promise.all(Array.from({ length: 10 }, () => listen('notifications/stream', stranger)));
    expect(pages.map(({ response }) => response.status)).toEqual(Array<number>(10).fill(200));
    expect((await listen('notifications/stream', stranger)).response.status).toBe(429);
    expect((await listen('notifications/stream', customer)).response.status).toBe(200);
  });
});

describe('the live stream of the staff', () => {
  const STREAM = 'admin/notifications/alerts/stream';
  const admin = signedInAs({ userId: 9, role: 'ADMIN' });
  const markSeen = (body: object, person = admin) =>
    request(app.getHttpServer()).put('/api/v1/admin/notifications/alerts/seen').set(person).send(body);
  const newsIn = async (person = admin) => {
    const { events } = await listen(STREAM, person);
    return () => events.at(-1)?.data;
  };
  beforeEach(() =>
    sequelize.query(
      `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, role, is_active, created_at, updated_at)
       VALUES (8, 'ha@test.example', '-', 'Hà', 'Vũ', 'STAFF', true, now(), now()),
              (9, 'bao@test.example', '-', 'Bảo', 'Lê', 'ADMIN', true, now(), now()),
              (10, 'cuong@test.example', '-', 'Cường', 'Lê', 'ADMIN', true, now(), now()) ON CONFLICT DO NOTHING`,
    ),
  );

  it('brings new alerts and the number of open ones, also after somebody settled one', async () => {
    const news = await newsIn(staff);
    await vi.waitFor(() => {
      expect(news()).toEqual({ newestId: 0, alerts: [], openCount: 0, unseenCount: 0 });
    });
    await alertStaff('Đơn mới MU5');
    await vi.waitFor(() => {
      expect(news()).toMatchObject({
        ...{ newestId: 1, openCount: 1, unseenCount: 1, alerts: [{ title: 'Đơn mới MU5', orderId: 5 }] },
      });
    });
    await request(app.getHttpServer()).put('/api/v1/admin/notifications/alerts/1/resolution').set(admin).expect(200);
    await vi.waitFor(() => {
      expect(news()).toMatchObject({ openCount: 0, unseenCount: 0, alerts: [] });
    });
  });

  it('tells every page of a person what was seen on one of them, and leaves the others alone', async () => {
    await alertStaff('Đơn 1');
    await alertStaff('Đơn 2');
    await alertStaff('Đơn 3');
    const [phone, desk, colleague] = [await newsIn(), await newsIn(), await newsIn(staff)];
    await markSeen({ alertIds: [2, 999] }).expect(204);
    await markSeen({ alertIds: [2] }).expect(204);
    await vi.waitFor(() => {
      for (const news of [phone, desk])
        expect(news()).toMatchObject({ openCount: 3, unseenCount: 2, alerts: [{ id: 3 }, { id: 1 }] });
    });
    const { body } = await request(app.getHttpServer())
      .get('/api/v1/admin/notifications/alerts')
      .set(admin)
      .expect(200);
    expect(body).toMatchObject({
      items: [
        { id: 3, isSeen: false },
        { id: 2, isSeen: true },
        { id: 1, isSeen: false },
      ],
    });
    await alertStaff('Đơn 4');
    // Looking at a list marks what it showed, not what came meanwhile.
    await markSeen({ upToId: 3 }).expect(204);
    await vi.waitFor(() => {
      expect(phone()).toMatchObject({ openCount: 4, unseenCount: 1, alerts: [{ id: 4 }] });
      expect(colleague()).toMatchObject({ unseenCount: 4 });
    });
  });

  it('loses no alert that is saved after a later one', async () => {
    const news = await newsIn();
    let finish!: () => void;
    const waiting = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const slow = inTransaction(async (transaction) => {
      const facts = { kind: 'order_placed', orderId: 5, dedupeKey: 'slow', title: 'Đơn chậm', lines: [] } as const;
      await app.get(NoticesService).alertAdmins(facts, transaction);
      await waiting;
    });
    await vi.waitFor(async () => {
      const [row] = await sequelize.query<{ last_value: string }>(
        `SELECT last_value FROM notifications.admin_alert_id_seq WHERE is_called`,
        { type: QueryTypes.SELECT },
      );
      expect(row?.last_value).toBe('1');
    });
    await alertStaff('Đơn nhanh');
    await vi.waitFor(() => {
      expect(news()).toMatchObject({ alerts: [{ id: 2, title: 'Đơn nhanh' }] });
    });
    finish();
    await slow;
    await vi.waitFor(() => {
      expect(news()).toMatchObject({ unseenCount: 2, alerts: [{ id: 2 }, { id: 1, title: 'Đơn chậm' }] });
    });
  });

  it('brings back an alert whose work came back, also to who had seen it', async () => {
    const keep = (title: string) =>
      inTransaction((transaction) =>
        app
          .get(NotificationsFacade)
          .keepAlerts({ kind: 'catalog_issue', alerts: [{ dedupeKey: 'product:1', title, lines: [] }] }, transaction),
      );
    await keep('Thiếu giá vốn');
    await markSeen({ alertIds: [1] }).expect(204);
    await keep('Thiếu giá vốn');
    const unseen = async () => ((await newsOf()) as { unseenCount: number }).unseenCount;
    const newsOf = async () => {
      const news = await newsIn();
      await vi.waitFor(() => {
        expect(news()).toBeDefined();
      });
      return news();
    };
    expect(await unseen()).toBe(0);
    await keep('Thiếu giá vốn và ảnh');
    expect(await unseen()).toBe(1);
  });

  describe('about the shop itself', () => {
    const helper = signedInAs({ userId: 10, role: 'ADMIN' });
    const reconcile = (dedupeKey: string): Promise<void> =>
      inTransaction((transaction) =>
        app
          .get(NoticesService)
          .alertAdmins(
            { kind: 'promotion_reconciliation', orderId: null, dedupeKey, title: 'Lệch khuyến mãi', lines: [] },
            transaction,
          ),
      );
    const listFor = async (person: typeof admin, query = {}) =>
      (
        await request(app.getHttpServer())
          .get('/api/v1/admin/notifications/alerts')
          .query(query)
          .set(person)
          .expect(200)
      ).body as { total: number; openCounts: Record<string, number> };
    const emailed = async () =>
      (
        await sequelize.query<{ recipient: string }>(
          `SELECT recipient FROM notifications.notification_delivery WHERE channel = 'email' ORDER BY id`,
          { type: QueryTypes.SELECT },
        )
      ).map(({ recipient }) => recipient);

    it('tells the main admin alone, on the bell, in the list and by email', async () => {
      const [main, other, colleague] = [await newsIn(), await newsIn(helper), await newsIn(staff)];
      await alertStaff('Đơn 1');
      await reconcile('a');
      await vi.waitFor(() => {
        expect(main()).toMatchObject({ openCount: 2, unseenCount: 2, newestId: 2 });
        for (const news of [other, colleague])
          expect(news()).toMatchObject({ openCount: 1, unseenCount: 1, newestId: 1 });
      });
      expect(await listFor(admin)).toMatchObject({ total: 2, openCounts: { orders: 1, system: 1 } });
      expect(await listFor(helper)).toMatchObject({ total: 1, openCounts: { orders: 1, system: 0 } });
      expect(await listFor(helper, { topic: 'system' })).toMatchObject({ total: 0 });
      expect(await emailed()).toEqual(['bao@test.example', 'cuong@test.example', 'bao@test.example']);
      await inTransaction((transaction) =>
        app
          .get(NotificationsFacade)
          .noticeAdmins({ subject: 'Agent', message: 'Đã dừng', severity: 'warning', dedupeKey: null }, transaction),
      );
      expect((await emailed()).slice(3)).toEqual(['bao@test.example']);
    });

    it('tells every admin while the main one cannot sign in, so that somebody hears of it', async () => {
      await sequelize.query('UPDATE identity."user" SET is_active = false WHERE id = 9');
      try {
        await reconcile('b');
        expect(await emailed()).toEqual(['cuong@test.example']);
        expect(await listFor(helper)).toMatchObject({ total: 1, openCounts: { system: 1 } });
      } finally {
        await sequelize.query('UPDATE identity."user" SET is_active = true WHERE id = 9');
      }
    });
  });

  it('takes a mark from staff only, and only one that says which alerts', async () => {
    await request(app.getHttpServer()).put('/api/v1/admin/notifications/alerts/seen').send({ upToId: 1 }).expect(401);
    await markSeen({ upToId: 1 }, customer).expect(403);
    await markSeen({ upToId: 1 }, staff).expect(204);
    for (const body of [{}, { alertIds: [] }, { upToId: 0 }, { upToId: 1, alertIds: [1] }])
      await markSeen(body).expect(400);
  });

  it('is not for customers', async () => {
    expect((await listen(STREAM, {})).response.status).toBe(401);
    expect((await listen(STREAM, customer)).response.status).toBe(403);
  });
});

const PREFERENCES = '/api/v1/notifications/preferences';
const SUBSCRIPTION = '/api/v1/notifications/push-subscription';
const NOTHING = { hasEmail: false, hasInbox: false, hasPush: false };
const save = (topics: readonly object[]) =>
  request(app.getHttpServer()).put(PREFERENCES).set(customer).send({ topics });
const browser = (name: string) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
  keys: { p256dh: Buffer.alloc(65, 4).toString('base64url'), auth: Buffer.alloc(16, 1).toString('base64url') },
});
const subscribe = (name: string, person = customer) =>
  request(app.getHttpServer()).put(SUBSCRIPTION).set(person).send(browser(name));
const deliveries = () =>
  sequelize.query<{ channel: string; status: string; lastError: string | null }>(
    `SELECT channel, status, last_error AS "lastError" FROM notifications.notification_delivery ORDER BY id`,
    { type: QueryTypes.SELECT },
  );
const inboxSize = async (): Promise<number> => {
  const { body } = await request(app.getHttpServer()).get('/api/v1/notifications').set(customer).expect(200);
  return (body as { total: number }).total;
};

describe('the preferences of a customer', () => {
  it('start with everything on, and keep money and contracts on whatever is sent', async () => {
    const { body } = await request(app.getHttpServer()).get(PREFERENCES).set(customer).expect(200);
    const all = { hasEmail: true, hasInbox: true, hasPush: true };
    expect(body).toEqual({
      pushKey: 'public-key',
      topics: ['service', 'delivery', 'loyalty', 'voucher', 'restock'].map((topic) => ({
        ...{ topic, isRequired: topic === 'service', ...all },
      })),
    });
    const saved = await save([
      { topic: 'service', ...NOTHING },
      { topic: 'voucher', ...NOTHING },
    ]).expect(200);
    const { topics } = saved.body as { topics: readonly object[] };
    expect(topics[0]).toEqual({ topic: 'service', isRequired: true, hasEmail: true, hasInbox: true, hasPush: false });
    expect(topics[3]).toEqual({ topic: 'voucher', isRequired: false, ...NOTHING });
    await notify('refund_update');
    expect(await deliveries()).toHaveLength(1);
    expect(await inboxSize()).toBe(1);
  });

  it('decide about the email and the inbox, and never tell one thing twice', async () => {
    await save([{ topic: 'voucher', ...NOTHING }]).expect(200);
    await notify('voucher_expiring', { dedupeKey: 'voucher:1' });
    expect(await deliveries()).toEqual([]);
    expect(await inboxSize()).toBe(0);

    await save([{ topic: 'voucher', hasEmail: true, hasInbox: false, hasPush: true }]).expect(200);
    await notify('voucher_expiring', { dedupeKey: 'voucher:1' });
    expect(await deliveries()).toEqual([]);
    await subscribe('a').expect(204);
    await notify('voucher_expiring', { dedupeKey: 'voucher:2' });
    expect(await deliveries()).toEqual([{ channel: 'email', status: 'pending', lastError: null }]);
    expect(await inboxSize()).toBe(0);
  });

  it('are their own, and refuse what is no choice', async () => {
    await save([{ topic: 'loyalty', ...NOTHING }]).expect(200);
    const { body } = await request(app.getHttpServer()).get(PREFERENCES).set(stranger).expect(200);
    expect((body as { topics: readonly object[] }).topics[2]).toMatchObject({ topic: 'loyalty', hasEmail: true });
    await save([]).expect(400);
    await save([{ topic: 'zalo', ...NOTHING }]).expect(400);
    await save([
      { topic: 'loyalty', ...NOTHING },
      { topic: 'loyalty', ...NOTHING },
    ]).expect(400);
    await request(app.getHttpServer()).get(PREFERENCES).expect(401);
    await request(app.getHttpServer()).put(PREFERENCES).send({ topics: [] }).expect(401);
    await request(app.getHttpServer()).put(SUBSCRIPTION).send(browser('a')).expect(401);
    await request(app.getHttpServer())
      .delete(SUBSCRIPTION)
      .send({ endpoint: browser('a').endpoint })
      .expect(401);
  });
});

describe('the browsers of a customer', () => {
  const sendDue = () => app.get(NotificationsFacade).sendDue();

  it('show a notice with its title and open the inbox', async () => {
    await subscribe('a').expect(204);
    await subscribe('a').expect(204);
    await subscribe('b').expect(204);
    await notify('order_confirmed');
    await sendDue();
    expect(push.sent.map(({ endpoint }) => endpoint).toSorted()).toEqual([
      browser('a').endpoint,
      browser('b').endpoint,
    ]);
    expect(push.sent[0]?.message.title).toBe('Về order_confirmed');
    expect(push.sent[0]?.message.url).toMatch(/\/vi\/account\/notifications$/);
  });

  it('are named for an admin by the customer they belong to, also once they are gone', async () => {
    await subscribe('a').expect(204);
    await notify('order_confirmed');
    await sequelize.query('TRUNCATE notifications.push_subscription');
    const { body } = await request(app.getHttpServer())
      .get('/api/v1/admin/notifications/deliveries')
      .set(signedInAs({ userId: 9, role: 'ADMIN' }))
      .expect(200);
    expect(body).toMatchObject({
      items: [
        { channel: 'push', recipient: 'khach@test.example' },
        { channel: 'email', recipient: 'khach@test.example' },
      ],
    });
  });

  it('belong to who uses them now, and only that person can stop them', async () => {
    await subscribe('a').expect(204);
    await subscribe('a', stranger).expect(204);
    await request(app.getHttpServer())
      .delete(SUBSCRIPTION)
      .set(customer)
      .send({ endpoint: browser('a').endpoint })
      .expect(204);
    await notify('order_confirmed');
    await notify('order_confirmed', { customerUserId: 2 });
    await sendDue();
    expect(push.sent).toHaveLength(1);
    await request(app.getHttpServer())
      .delete(SUBSCRIPTION)
      .set(stranger)
      .send({ endpoint: browser('a').endpoint })
      .expect(204);
    await notify('order_confirmed', { customerUserId: 2 });
    await sendDue();
    expect(push.sent).toHaveLength(1);
  });

  it('are forgotten once they are gone, and tried again when their service fails', async () => {
    await subscribe('a').expect(204);
    push.outcome = 'failing';
    await notify('order_confirmed', { email: { subject: 'Đơn', html: '' } });
    await sendDue();
    const failed = (await deliveries()).find(({ channel }) => channel === 'push');
    expect(failed).toEqual({ channel: 'push', status: 'failed', lastError: 'The push service answered 503.' });
    // The email went out all the same.
    expect(mailer.sent).toHaveLength(1);
    push.outcome = 'gone';
    await sequelize.query(`UPDATE notifications.notification_delivery SET scheduled_at = now()`);
    await sendDue();
    await notify('order_confirmed');
    expect((await deliveries()).map(({ channel, status }) => `${channel} ${status}`)).toEqual([
      ...['email sent', 'push skipped', 'email pending'],
    ]);
  });

  it('get nothing while Web Push is off', async () => {
    await subscribe('a').expect(204);
    push.applicationKey = null;
    const { body } = await request(app.getHttpServer()).get(PREFERENCES).set(customer).expect(200);
    expect(body).toMatchObject({ pushKey: null });
    await notify('order_confirmed');
    expect((await deliveries()).map(({ channel }) => channel)).toEqual(['email']);
  });

  it('are only taken at a known push service', async () => {
    const take = (endpoint: string) =>
      request(app.getHttpServer())
        .put(SUBSCRIPTION)
        .set(customer)
        .send({ ...browser('a'), endpoint });
    await take('https://10.0.0.1/steal').expect(400);
    await take('http://fcm.googleapis.com/a').expect(400);
  });

  it('are at most ten', async () => {
    for (let index = 0; index < 12; index += 1) await subscribe(`b${String(index)}`).expect(204);
    const rows = await sequelize.query<{ endpoint: string }>(
      'SELECT endpoint FROM notifications.push_subscription ORDER BY id',
      { type: QueryTypes.SELECT },
    );
    expect(rows).toHaveLength(10);
    expect(rows[0]?.endpoint).toBe(browser('b2').endpoint);
  });
});
