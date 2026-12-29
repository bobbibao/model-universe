import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';
import { consumeOfConnection } from './connection-limit.js';

/** Of every tool together; enough to go through a shelf of products with somebody. */
const LIMIT = { keyPrefix: 'admin-mcp', points: 300, duration: 15 * 60 } as const;

@Injectable()
export class ConnectionLimitGuard implements CanActivate {
  private readonly limiter;

  constructor(factory: RateLimiterFactory) {
    this.limiter = factory.create(LIMIT);
  }

  canActivate(context: ExecutionContext): Promise<boolean> {
    return consumeOfConnection(this.limiter, context);
  }
}
