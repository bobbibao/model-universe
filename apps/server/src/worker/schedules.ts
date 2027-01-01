import { getQueueToken } from '@nestjs/bullmq';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModuleRef } from '@nestjs/core';
import type { Queue } from 'bullmq';
import type { Env } from '#platform/config/env.schema.js';
import type { QueueName } from '#platform/queue/queues.js';

interface ISchedule {
  /** Also the job name. Fixed, so a restart updates the schedule instead of adding a second one. */
  readonly id: string;
  readonly queue: QueueName;
  readonly everySeconds: number;
}

const SCHEDULES: readonly ISchedule[] = [
  { id: 'reconcile-open-links', queue: 'payments', everySeconds: 60 },
  { id: 'process-refunds', queue: 'payments', everySeconds: 60 },
  { id: 'cancel-overdue-orders', queue: 'fulfillment', everySeconds: 60 },
  { id: 'expire-checkouts', queue: 'fulfillment', everySeconds: 60 },
  { id: 'book-waybills', queue: 'fulfillment', everySeconds: 60 },
  { id: 'sync-shipments', queue: 'fulfillment', everySeconds: 60 },
  { id: 'follow-holds', queue: 'fulfillment', everySeconds: 60 },
  { id: 'send-due-messages', queue: 'notifications', everySeconds: 10 },
  { id: 'remind-of-late-orders', queue: 'notifications', everySeconds: 60 },
  { id: 'announce-restocks', queue: 'catalog', everySeconds: 60 },
  { id: 'check-products', queue: 'catalog', everySeconds: 600 },
  { id: 'link-telegram-groups', queue: 'maintenance', everySeconds: 60 },
  { id: 'follow-pawn-due-dates', queue: 'maintenance', everySeconds: 60 },
  { id: 'announce-expiring-vouchers', queue: 'maintenance', everySeconds: 600 },
  { id: 'run-weekly-sale', queue: 'maintenance', everySeconds: 60 },
  { id: 'follow-up-marketing', queue: 'marketing', everySeconds: 60 },
  { id: 'sync-marketing-metrics', queue: 'marketing', everySeconds: 3600 },
  { id: 'learn-from-customers', queue: 'assistant', everySeconds: 60 },
  { id: 'tell-assistant-outcomes', queue: 'assistant', everySeconds: 600 },
  { id: 'teach-assistant', queue: 'assistant', everySeconds: 86_400 },
  { id: 'prune-customer-memory', queue: 'assistant', everySeconds: 3600 },
  { id: 'prune-expired-records', queue: 'maintenance', everySeconds: 3600 },
  { id: 'watch-backups', queue: 'maintenance', everySeconds: 1800 },
  { id: 'compare-records', queue: 'maintenance', everySeconds: 86_400 },
  { id: 'remove-unused-pictures', queue: 'maintenance', everySeconds: 86_400 },
  { id: 'prepare-audit-months', queue: 'maintenance', everySeconds: 86_400 },
];

/** Repeats the background jobs, or stops them in a test copy of the shop (`DISABLE_BACKGROUND_JOBS`). */
@Injectable()
export class SchedulesService implements OnApplicationBootstrap {
  constructor(
    private readonly moduleRef: ModuleRef,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const isDisabled = this.config.get('DISABLE_BACKGROUND_JOBS', { infer: true });
    for (const { id, queue: name, everySeconds } of SCHEDULES) {
      const queue = this.moduleRef.get<Queue>(getQueueToken(name), { strict: false });
      if (isDisabled) await queue.removeJobScheduler(id);
      else await queue.upsertJobScheduler(id, { every: everySeconds * 1000 }, { name: id });
    }
  }
}
