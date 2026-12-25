import type { ExecutionContext } from '@nestjs/common';
import { RateLimiterMemory, type RateLimiterRedis } from 'rate-limiter-flexible';
import { beforeEach, expect, it } from 'vitest';
import { McpLimitGuard } from '#modules/growth/mcp/http/mcp-limit.guard.js';
import type { IRateLimit, RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';

const message = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
const requestOf = (ip: string, body: unknown): ExecutionContext =>
  ({ switchToHttp: () => ({ getRequest: () => ({ ip, body }) }) }) as Partial<ExecutionContext> as ExecutionContext;

let guard: McpLimitGuard;
beforeEach(() => {
  const limiters: Pick<RateLimiterFactory, 'create'> = {
    create: (limit: IRateLimit) => new RateLimiterMemory(limit) as RateLimiterMemory & RateLimiterRedis,
  };
  guard = new McpLimitGuard(limiters as RateLimiterFactory);
});

it('stops an address after 600 messages and leaves the others alone', async () => {
  for (let count = 0; count < 600; count += 1) await guard.canActivate(requestOf('1.1.1.1', message));
  await expect(guard.canActivate(requestOf('1.1.1.1', message))).rejects.toMatchObject({
    code: 'rate_limited',
    reason: 'TOO_MANY_REQUESTS',
  });
  expect(await guard.canActivate(requestOf('2.2.2.2', message))).toBe(true);
});

it('counts every message of a batch', async () => {
  const batch = Array.from({ length: 400 }, () => message);
  expect(await guard.canActivate(requestOf('1.1.1.1', batch))).toBe(true);
  await expect(guard.canActivate(requestOf('1.1.1.1', batch))).rejects.toMatchObject({ code: 'rate_limited' });
});
