import { OnWorkerEvent, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { JobWatchService } from './job-watch.service.js';

/** A processor of repeated jobs whose failures reach the shop. */
export abstract class WatchedWorkerHost extends WorkerHost {
  @Inject(JobWatchService) private readonly watch!: JobWatchService;
  private readonly log = new Logger(WatchedWorkerHost.name);

  @OnWorkerEvent('failed')
  async onFailed(job: Job | undefined, error: Error): Promise<void> {
    if (!job) return;
    const about = { queue: job.queueName, job: job.name, attempts: job.attemptsMade };
    if (job.finishedOn === undefined) {
      this.log.warn('A job failed and will run again.', about, error);
      return;
    }
    this.log.error('A job was given up after its last attempt.', about, error);
    await this.watch.gaveUp(job, error);
  }

  @OnWorkerEvent('completed')
  async onCompleted(job: Job): Promise<void> {
    await this.watch.succeeded(job);
  }
}
