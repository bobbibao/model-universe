import { setTimeout as wait } from 'node:timers/promises';
import { getQueueToken } from '@nestjs/bullmq';
import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModuleRef } from '@nestjs/core';
import { PostgresOutboxStore } from '@nestjs/outbox/postgres';
import type { Job, Queue } from 'bullmq';
import type { Env } from '#platform/config/env.schema.js';
import { QUEUES } from '#platform/queue/queues.js';
import { type IProblem, ProblemsService } from './problems.service.js';

const MINUTE_MS = 60_000;
/** Longer than a run of the slowest job. */
const QUEUE_PATIENCE_MS = 15 * MINUTE_MS;
/** The relay looks every second. */
const OUTBOX_PATIENCE_MS = 5 * MINUTE_MS;
const REDIS_PATIENCE_MS = 5000;

const REDIS_SILENT: IProblem = {
  where: 'Redis',
  code: 'redis_silent',
  message: 'Redis không trả lời, nên các việc chạy nền đang dừng.',
};
const OUTBOX_WAITING: IProblem = {
  where: 'outbox',
  code: 'outbox_waiting',
  message: 'Sự kiện của cửa hàng không được chuyển đi: thông báo, điểm và các việc theo sau đơn hàng đang chậm.',
};
const OUTBOX_GIVEN_UP: IProblem = {
  where: 'outbox',
  code: 'outbox_given_up',
  message: 'Có sự kiện đã thử hết số lần mà không chuyển đi được.',
};
const stillQueue = (name: string): IProblem => ({
  where: `queue ${name}`,
  code: 'queue_still',
  message: `Hàng đợi "${name}" đứng yên: có việc đến hạn mà không chạy.`,
});

/** `delay` becomes 0 when a job is due, and is the pause before another attempt; `opts.delay` is the first wait. */
const dueAt = ({ timestamp, opts, processedOn, delay }: Job): number =>
  Math.max(timestamp + (opts.delay ?? 0), (processedOn ?? 0) + delay);
const minutesSince = (time: number): number => Math.round((Date.now() - time) / MINUTE_MS);

/**
 * Looks every minute whether the background work moves. By a clock of its own, because a queue cannot tell that it
 * stands still.
 */
@Injectable()
export class BackgroundWatchService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(BackgroundWatchService.name);
  private readonly isDisabled: boolean;
  private timer: NodeJS.Timeout | undefined;
  private isLooking = false;

  constructor(
    config: ConfigService<Env, true>,
    private readonly moduleRef: ModuleRef,
    private readonly outbox: PostgresOutboxStore,
    private readonly problems: ProblemsService,
  ) {
    this.isDisabled = config.get('DISABLE_BACKGROUND_JOBS', { infer: true });
  }

  onApplicationBootstrap(): void {
    if (!this.isDisabled) this.timer = setInterval(() => void this.lookOnce(), MINUTE_MS);
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  async look(): Promise<void> {
    await this.lookAtOutbox();
    const oldest = await this.oldestDueJobs();
    if (!oldest) {
      await this.problems.raise(REDIS_SILENT, `Không trả lời trong ${REDIS_PATIENCE_MS / 1000} giây.`);
      return;
    }
    await this.problems.settle(REDIS_SILENT);
    for (const { name, job } of oldest) {
      if (job && Date.now() - dueAt(job) > QUEUE_PATIENCE_MS)
        await this.problems.raise(stillQueue(name), `"${job.name}" chờ ${minutesSince(dueAt(job))} phút.`);
      else await this.problems.settle(stillQueue(name));
    }
  }

  private async lookOnce(): Promise<void> {
    if (this.isLooking) return;
    this.isLooking = true;
    try {
      await this.look();
    } catch (error) {
      // Without the database there is nowhere to save it; the health check of the process fails then.
      this.logger.error(error, 'The background work was not checked.');
    } finally {
      this.isLooking = false;
    }
  }

  private async lookAtOutbox(): Promise<void> {
    const { oldestDueAt, pending, deadLetters } = await this.outbox.stats(Date.now());
    if (oldestDueAt !== null && Date.now() - oldestDueAt > OUTBOX_PATIENCE_MS)
      await this.problems.raise(OUTBOX_WAITING, `${pending} sự kiện chờ, lâu nhất ${minutesSince(oldestDueAt)} phút.`);
    else await this.problems.settle(OUTBOX_WAITING);
    if (deadLetters > 0) await this.problems.raise(OUTBOX_GIVEN_UP, `${deadLetters} sự kiện.`);
    else await this.problems.settle(OUTBOX_GIVEN_UP);
  }

  /** `null` while Redis does not answer; its client would wait for ever. */
  private async oldestDueJobs(): Promise<readonly { readonly name: string; readonly job: Job | undefined }[] | null> {
    const answered = new AbortController();
    const answers = Promise.all(
      Object.keys(QUEUES).map(async (name) => {
        const queue = this.moduleRef.get<Queue>(getQueueToken(name), { strict: false });
        const [waiting, delayed] = await Promise.all([
          queue.getJobs(['waiting'], 0, 0, true),
          queue.getJobs(['delayed'], 0, 0, true),
        ]);
        const jobs = [...waiting, ...delayed].toSorted((a, b) => dueAt(a) - dueAt(b));
        return { name, job: jobs[0] };
      }),
    );
    try {
      return await Promise.race([
        answers.catch(() => null),
        wait(REDIS_PATIENCE_MS, null, { signal: answered.signal, ref: false }),
      ]);
    } finally {
      answered.abort();
    }
  }
}
