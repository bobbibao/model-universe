import { getQueueToken } from '@nestjs/bullmq';
import type { TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { FakeChatNotifier } from '#test/fakes/fake-chat.notifier.js';
import type { BackgroundWatchService } from '../../src/worker/background-watch.service.js';
import { startWorker } from '../support/test-apps.js';

const reportDifferences = vi.fn<() => Promise<void>>();
const chat = new FakeChatNotifier();
let worker: TestingModule;
let sequelize: Sequelize;
let watch: BackgroundWatchService;
beforeAll(async () => {
  // Neither schedules nor the relay: whatever is told here goes without them.
  vi.stubEnv('DISABLE_BACKGROUND_JOBS', 'true');
  vi.stubEnv('WORKER_HEALTH_PORT', '21118');
  const { ReconciliationFacade } = await import('#modules/operations/reconciliation/index.js');
  const { CHAT_NOTIFIER } =
    await import('#modules/operations/notifications/application/telegram/ports/chat-notifier.interface.js');
  worker = await startWorker({
    override: (builder) =>
      builder
        .overrideProvider(ReconciliationFacade)
        .useValue({ reportDifferences })
        .overrideProvider(CHAT_NOTIFIER)
        .useValue(chat),
  });
  sequelize = worker.get(Sequelize);
  const { BackgroundWatchService: Watch } = await import('../../src/worker/background-watch.service.js');
  watch = worker.get(Watch);
  await sequelize.query(
    `INSERT INTO notifications.telegram_group (topic, chat_id, title, linked_at)
     VALUES ('main', '-1', 'Shop', now()), ('system', '-2', 'Shop', now())`,
  );
});
afterAll(async () => {
  await worker.close();
  vi.unstubAllEnvs();
});
beforeEach(() => {
  chat.sent.length = 0;
  reportDifferences.mockReset().mockResolvedValue();
});

const queue = (name: string) => worker.get<Queue>(getQueueToken(name), { strict: false });
const statusOf = async (code: string) => {
  const rows = await sequelize.query<{ status: string }>(
    `SELECT DISTINCT g.status FROM audit.incident_group g JOIN audit.incident i USING (fingerprint)
      WHERE i.details->>'code' = :code`,
    { replacements: { code }, type: QueryTypes.SELECT },
  );
  return rows.map(({ status }) => status);
};
/** The messages in the group for technical problems, by the line that says what is wrong. */
const told = () => chat.sent.filter(({ chatId }) => chatId === '-2').map(({ message }) => message.lines[2]);

it('tells once that a job was given up, and forgets it when the job works again', async () => {
  const run = async (): Promise<void> => {
    const job = await queue('maintenance').add('compare-records', {}, { attempts: 1 });
    await vi.waitFor(async () => {
      expect(['failed', 'completed']).toContain(await job.getState());
    });
  };
  const code = 'job_failed:compare-records';
  reportDifferences.mockRejectedValue(new Error('PostgreSQL is away.'));
  await run();
  await vi.waitFor(() => {
    expect(told()).toEqual(['Lỗi: Việc "compare-records" đã thử hết số lần mà vẫn lỗi.']);
  });
  await run();
  expect(await statusOf(code)).toEqual(['open']);

  reportDifferences.mockResolvedValue();
  await run();
  await vi.waitFor(async () => {
    expect(await statusOf(code)).toEqual(['resolved']);
  });
  expect(told()).toHaveLength(1);
  reportDifferences.mockRejectedValue(new Error('Again.'));
  await run();
  await vi.waitFor(() => {
    expect(told()).toHaveLength(2);
  });
});

it('tells each kind of event that cannot be handled', async () => {
  await queue('events').add('orders.OrderVanished.v1', { id: 'lost-1' }, { jobId: 'lost-1' });
  await vi.waitFor(async () => {
    expect(await statusOf('event_failed:orders.OrderVanished.v1')).toEqual(['open']);
  });
});

it('tells about a queue that stands still until it moves', async () => {
  await watch.look();
  expect(await statusOf('queue_still')).toEqual([]);
  await queue('catalog').pause();
  await queue('catalog').add('announce-restocks', {}, { timestamp: Date.now() - 20 * 60_000 });
  await queue('payments').pause();
  await queue('payments').add('process-refunds', {});
  await watch.look();
  await watch.look();
  expect(told()).toEqual(['Lỗi: Hàng đợi "catalog" đứng yên: có việc đến hạn mà không chạy.']);
  await queue('catalog').resume();
  await queue('payments').resume();
  await vi.waitFor(async () => {
    expect(await queue('catalog').getJobCountByTypes('waiting', 'active')).toBe(0);
  });
  await watch.look();
  expect(await statusOf('queue_still')).toEqual(['resolved']);
});

it('does not count the pause before a repeated job as waiting', async () => {
  await queue('catalog').pause();
  const dayMs = 86_400_000;
  // As a nightly job is the moment it becomes due: made a day ago to run now.
  await queue('catalog').add('announce-restocks', {}, { timestamp: Date.now() - dayMs, delay: dayMs });
  await watch.look();
  expect(told()).toEqual([]);
  await queue('catalog').resume();
});

it('tells about events that wait in the outbox, and about those it gave up', async () => {
  // The reports of the other tests wait there too.
  await sequelize.query(`UPDATE outbox.messages SET available_at = available_at - 3600000`);
  await watch.look();
  await watch.look();
  expect(told()).toEqual([expect.stringContaining('Sự kiện của cửa hàng không được chuyển đi')]);
  await sequelize.query('TRUNCATE outbox.messages');
  await watch.look();
  expect(await statusOf('outbox_waiting')).toEqual(['resolved']);

  const { PostgresOutboxStore } = await import('@nestjs/outbox/postgres');
  const store = worker.get(PostgresOutboxStore, { strict: false });
  const stats = await store.stats(Date.now());
  vi.spyOn(store, 'stats').mockResolvedValue({ ...stats, deadLetters: 2 });
  await watch.look();
  vi.restoreAllMocks();
  expect(told()).toHaveLength(2);
  expect(await statusOf('outbox_given_up')).toEqual(['open']);
});

it('tells that Redis does not answer, without Redis', async () => {
  vi.spyOn(queue('loyalty'), 'getJobs').mockReturnValue(new Promise(() => undefined));
  await watch.look();
  expect(told()).toEqual(['Lỗi: Redis không trả lời, nên các việc chạy nền đang dừng.']);
  vi.restoreAllMocks();
  await watch.look();
  expect(await statusOf('redis_silent')).toEqual(['resolved']);
}, 20_000);
