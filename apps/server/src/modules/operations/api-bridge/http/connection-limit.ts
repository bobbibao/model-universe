import type { ExecutionContext } from '@nestjs/common';
import { McpExecutionContext } from '@nestjs/mcp';
import { RateLimitedError } from '#common/domain/rate-limited.error.js';
import { rememberApplication } from '#platform/context/acting-application.js';
import { consumeRateLimit } from '#platform/http/consume-rate-limit.js';
import type { RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';
import { connectedApplication } from './connected-application.js';

/** One limit for each connection: an application that runs wild slows down nobody else. */
export const consumeOfConnection = async (
  limiter: ReturnType<RateLimiterFactory['create']>,
  context: ExecutionContext,
): Promise<true> => {
  const { connectionId, application: name } = connectedApplication(McpExecutionContext.create(context).getAuthInfo());
  rememberApplication({ name, connectionId });
  const waitSeconds = await consumeRateLimit(limiter, String(connectionId));
  if (waitSeconds !== null)
    throw new RateLimitedError(
      `This connection asked too often. Try again in ${waitSeconds} seconds.`,
      waitSeconds,
      'TOO_MANY_REQUESTS',
    );
  return true;
};
