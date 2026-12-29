import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { RateLimitedError } from '#common/domain/rate-limited.error.js';
import { consumeRateLimit } from '#platform/http/consume-rate-limit.js';
import { RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';

const WINDOW_SECONDS = 15 * 60;
/** Everybody who uses Claude or ChatGPT on the web shares the addresses of these companies. */
const MAX_REQUESTS = 1200;

/** Of one address, before anybody looks at its token. */
@Injectable()
export class AddressLimitGuard implements CanActivate {
  private readonly limiter;

  constructor(factory: RateLimiterFactory) {
    this.limiter = factory.create({ keyPrefix: 'admin-mcp-address', points: MAX_REQUESTS, duration: WINDOW_SECONDS });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { ip = 'unknown' } = context.switchToHttp().getRequest<Request>();
    const waitSeconds = await consumeRateLimit(this.limiter, ip);
    if (waitSeconds !== null)
      throw new RateLimitedError('Too many requests. Try again in a few minutes.', waitSeconds, 'TOO_MANY_REQUESTS');
    return true;
  }
}
