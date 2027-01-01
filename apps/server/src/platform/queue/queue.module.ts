import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema.js';
import { QUEUES } from './queues.js';

const HOUR_SECONDS = 3600;

@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const url = config.get('REDIS_URL', { infer: true });
        return {
          // Workers wait for Redis to come back instead of failing their jobs.
          connection: { url, maxRetriesPerRequest: null },
          defaultJobOptions: {
            // About ten minutes in all: 5 s, 10 s, 20 s, ...
            attempts: 8,
            backoff: { type: 'exponential', delay: 5000, jitter: 0.5 },
            removeOnComplete: { age: 24 * HOUR_SECONDS, count: 1000 },
            removeOnFail: { age: 30 * 24 * HOUR_SECONDS },
          },
        };
      },
    }),
    BullModule.registerQueue(...Object.keys(QUEUES).map((name) => ({ name }))),
  ],
  exports: [BullModule],
})
export class QueueModule {}
