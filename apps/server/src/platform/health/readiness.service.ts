import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { HealthCheckService, HealthIndicatorService, SequelizeHealthIndicator } from '@nestjs/terminus';
import type { Queue } from 'bullmq';

const TIMEOUT_MS = 1500;

/** Whether this process can serve: rejects with a 503 while PostgreSQL or Redis does not answer. */
@Injectable()
export class ReadinessService {
  constructor(
    private readonly health: HealthCheckService,
    private readonly database: SequelizeHealthIndicator,
    private readonly indicators: HealthIndicatorService,
    @InjectQueue('maintenance') private readonly queue: Queue,
  ) {}

  async assertReady(): Promise<void> {
    await this.health.check([
      () => this.database.pingCheck('database').withTimeout(TIMEOUT_MS),
      () =>
        this.indicators
          .check('redis')
          .attempt(() => this.queue.count())
          .withTimeout(TIMEOUT_MS),
    ]);
  }
}
