import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { McpExecutionContext } from '@nestjs/mcp';
import { RateLimitedError } from '#common/domain/rate-limited.error.js';
import { consumeRateLimit } from '#platform/http/consume-rate-limit.js';
import { RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';
import { connectedApplication } from './connected-application.js';

const WINDOW_SECONDS = 15 * 60;
/** Enough to go through a shelf of products with somebody. */
const MAX_CALLS = 300;

/** Of one connection: an application that runs wild does not slow down the shop. */
@Injectable()
export class ConnectionLimitGuard implements CanActivate {
  private readonly limiter;

  constructor(factory: RateLimiterFactory) {
    this.limiter = factory.create({ keyPrefix: 'admin-mcp', points: MAX_CALLS, duration: WINDOW_SECONDS });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { connectionId } = connectedApplication(McpExecutionContext.create(context).getAuthInfo());
    const waitSeconds = await consumeRateLimit(this.limiter, String(connectionId));
    if (waitSeconds !== null)
      throw new RateLimitedError(
        `This connection asked too often. Try again in ${waitSeconds} seconds.`,
        waitSeconds,
        'TOO_MANY_REQUESTS',
      );
    return true;
  }
}
