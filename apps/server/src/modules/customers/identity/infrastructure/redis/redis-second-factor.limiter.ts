import { Injectable } from '@nestjs/common';
import type { RateLimiterRedis } from 'rate-limiter-flexible';
import { consumeRateLimit } from '#platform/http/consume-rate-limit.js';
import { RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';
import type { ISecondFactorLimiter } from '../../application/second-factor/ports/second-factor-limiter.interface.js';

const WINDOW_SECONDS = 15 * 60;
const MAX_CODES = 10;

@Injectable()
export class RedisSecondFactorLimiter implements ISecondFactorLimiter {
  private readonly limiter: RateLimiterRedis;

  constructor(factory: RateLimiterFactory) {
    this.limiter = factory.create({ keyPrefix: 'second-factor', points: MAX_CODES, duration: WINDOW_SECONDS });
  }

  take(userId: number): Promise<number | null> {
    return consumeRateLimit(this.limiter, String(userId));
  }

  async clear(userId: number): Promise<void> {
    await this.limiter.delete(String(userId));
  }
}
