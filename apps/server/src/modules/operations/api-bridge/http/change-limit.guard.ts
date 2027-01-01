import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';
import { consumeOfConnection } from './connection-limit.js';

/** Of the tools that change something. A person cannot look at more than that, and somebody has to. */
const LIMIT = { keyPrefix: 'connected-change', points: 60, duration: 15 * 60 } as const;

@Injectable()
export class ChangeLimitGuard implements CanActivate {
  private readonly limiter;

  constructor(factory: RateLimiterFactory) {
    this.limiter = factory.create(LIMIT);
  }

  canActivate(context: ExecutionContext): Promise<boolean> {
    return consumeOfConnection(this.limiter, context);
  }
}
