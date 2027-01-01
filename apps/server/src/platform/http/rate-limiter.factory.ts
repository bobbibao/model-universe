import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { RateLimiterMemory, RateLimiterRedis } from 'rate-limiter-flexible';
import type { Env } from '#platform/config/env.schema.js';

export interface IRateLimit {
  /** Names the counter in Redis: the same name shares one counter. */
  readonly keyPrefix: string;
  readonly points: number;
  readonly duration: number;
}

/** Counters shared by every api process; while Redis does not answer, each process counts for itself. */
@Injectable()
export class RateLimiterFactory implements OnModuleInit, OnModuleDestroy {
  private readonly redis: Redis;

  constructor(config: ConfigService<Env, true>) {
    this.redis = new Redis(config.get('REDIS_URL', { infer: true }), {
      lazyConnect: true,
      // Nobody waits for a lost connection: the process counts for itself until it is back.
      enableOfflineQueue: false,
      maxRetriesPerRequest: 0,
      commandTimeout: 1000,
    });
    // Without a listener ioredis prints every lost connection; the readiness check reports it.
    this.redis.on('error', () => undefined);
  }

  create(limit: IRateLimit): RateLimiterRedis {
    return new RateLimiterRedis({
      ...limit,
      storeClient: this.redis,
      rejectIfRedisNotReady: true,
      insuranceLimiter: new RateLimiterMemory(limit),
    });
  }

  /** Keeps trying in the background when Redis does not answer yet. */
  async onModuleInit(): Promise<void> {
    await this.redis.connect().catch(() => undefined);
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}
