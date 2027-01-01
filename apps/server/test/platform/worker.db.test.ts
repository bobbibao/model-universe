import { getQueueToken } from '@nestjs/bullmq';
import type { TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import { afterEach, expect, it, vi } from 'vitest';
import { startWorker } from '../support/test-apps.js';

// Below the ports that Linux gives to outgoing connections; those can be taken at any moment.
const HEALTH_PORT = '21117';
let worker: TestingModule;
afterEach(async () => {
  await worker.close();
  vi.unstubAllEnvs();
  vi.resetModules();
});
const queue = (name: string) => worker.get<Queue>(getQueueToken(name), { strict: false });

it('schedules its jobs and answers only its health checks', async () => {
  vi.stubEnv('WORKER_HEALTH_PORT', HEALTH_PORT);
  worker = await startWorker();
  expect((await queue('payments').getJobSchedulers()).map(({ key, every }) => [key, every]).toSorted()).toEqual([
    ['process-refunds', 60_000],
    ['reconcile-open-links', 60_000],
  ]);
  expect((await queue('fulfillment').getJobSchedulers()).map(({ key, every }) => [key, every]).toSorted()).toEqual([
    ['book-waybills', 60_000],
    ['cancel-overdue-orders', 60_000],
    ['expire-checkouts', 60_000],
    ['follow-holds', 60_000],
    ['sync-shipments', 60_000],
  ]);
  expect((await queue('maintenance').getJobSchedulers()).map(({ key, every }) => [key, every]).toSorted()).toEqual([
    ['announce-expiring-vouchers', 600_000],
    ['compare-records', 86_400_000],
    ['follow-pawn-due-dates', 60_000],
    ['link-telegram-groups', 60_000],
    ['prepare-audit-months', 86_400_000],
    ['prune-expired-records', 3_600_000],
    ['remove-unused-pictures', 86_400_000],
    ['run-weekly-sale', 60_000],
    ['watch-backups', 1_800_000],
  ]);
  expect((await queue('assistant').getJobSchedulers()).map(({ key, every }) => [key, every]).toSorted()).toEqual([
    ['learn-from-customers', 60_000],
    ['prune-customer-memory', 3_600_000],
    ['teach-assistant', 86_400_000],
    ['tell-assistant-outcomes', 600_000],
  ]);
  expect((await queue('catalog').getJobSchedulers()).map(({ key, every }) => [key, every]).toSorted()).toEqual([
    ['announce-restocks', 60_000],
    ['check-products', 600_000],
  ]);
  expect((await queue('marketing').getJobSchedulers()).map(({ key, every }) => [key, every]).toSorted()).toEqual([
    ['follow-up-marketing', 60_000],
    ['sync-marketing-metrics', 3_600_000],
  ]);
  expect((await queue('notifications').getJobSchedulers()).map(({ key, every }) => [key, every])).toEqual([
    ['remind-of-late-orders', 60_000],
    ['send-due-messages', 10_000],
  ]);
  const statusOf = async (path: string) => (await fetch(`http://127.0.0.1:${HEALTH_PORT}${path}`)).status;
  expect(await statusOf('/health/live')).toBe(200);
  expect(await statusOf('/health/ready')).toBe(200);
  expect(await statusOf('/api/v1/payments')).toBe(404);
});

it('removes the schedules when background jobs are disabled', async () => {
  vi.stubEnv('WORKER_HEALTH_PORT', HEALTH_PORT);
  vi.stubEnv('DISABLE_BACKGROUND_JOBS', 'true');
  worker = await startWorker();
  for (const name of ['payments', 'fulfillment', 'marketing', 'maintenance', 'notifications', 'catalog', 'assistant'])
    expect(await queue(name).getJobSchedulers()).toEqual([]);
});
