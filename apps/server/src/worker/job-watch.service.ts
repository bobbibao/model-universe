import { Injectable, Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { type IProblem, ProblemsService } from './problems.service.js';

const problemOf = ({ name, queueName }: Pick<Job, 'name' | 'queueName'>): IProblem => ({
  where: `queue ${queueName}`,
  code: `job_failed:${name}`,
  message: `Việc "${name}" đã thử hết số lần mà vẫn lỗi.`,
});

/** Tells about a repeated job that was given up, until a later run of the same job succeeds. */
@Injectable()
export class JobWatchService {
  private readonly logger = new Logger(JobWatchService.name);
  /** The jobs that worked last time in this process: nothing to settle. */
  private readonly healthy = new Set<string>();

  constructor(private readonly problems: ProblemsService) {}

  async gaveUp(job: Job, error: Error): Promise<void> {
    this.healthy.delete(job.name);
    await this.problems.raise(problemOf(job), `${job.attemptsMade} lần. ${error.message}`).catch(this.logFailure);
  }

  async succeeded(job: Job): Promise<void> {
    if (this.healthy.has(job.name)) return;
    this.healthy.add(job.name);
    await this.problems.settle(problemOf(job)).catch((failure: unknown) => {
      this.healthy.delete(job.name);
      this.logFailure(failure);
    });
  }

  private readonly logFailure = (error: unknown): void => {
    this.logger.error(error, 'The state of a job was not saved.');
  };
}
