import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { RateLimiterRedis } from 'rate-limiter-flexible';
import { RateLimitedError } from '#common/domain/rate-limited.error.js';
import { consumeRateLimit } from '#platform/http/consume-rate-limit.js';
import { RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';

/** Of one address: an assistant sends about three messages for a question, and many people can share its address. */
const MESSAGE_LIMIT = { keyPrefix: 'mcp', points: 600, duration: 15 * 60 };

@Injectable()
export class McpLimitGuard implements CanActivate {
  private readonly limiter: RateLimiterRedis;

  constructor(limiters: RateLimiterFactory) {
    this.limiter = limiters.create(MESSAGE_LIMIT);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { ip = 'unknown', body } = context.switchToHttp().getRequest<Request<unknown, unknown, unknown>>();
    // Older clients may send several messages in one request.
    const messages = Array.isArray(body) ? Math.max(body.length, 1) : 1;
    const waitSeconds = await consumeRateLimit(this.limiter, ip, messages);
    if (waitSeconds !== null) {
      throw new RateLimitedError('Too many requests. Try again in a few minutes.', waitSeconds, 'TOO_MANY_REQUESTS');
    }
    return true;
  }
}
