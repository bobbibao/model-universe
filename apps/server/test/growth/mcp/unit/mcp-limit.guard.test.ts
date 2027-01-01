import type { ExecutionContext } from '@nestjs/common';
import { RateLimiterMemory, type RateLimiterRedis } from 'rate-limiter-flexible';
import { beforeEach, expect, it, vi } from 'vitest';
import { McpLimitGuard } from '#modules/growth/mcp/http/mcp-limit.guard.js';
import type { IMcpSettings, McpSettingsService } from '#modules/growth/mcp/services/mcp-settings.service.js';
import type { McpUsageService } from '#modules/growth/mcp/services/mcp-usage.service.js';
import type { IRateLimit, RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';

const message = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
const requestOf = (ip: string, body: unknown): ExecutionContext =>
  ({ switchToHttp: () => ({ getRequest: () => ({ ip, body }) }) }) as Partial<ExecutionContext> as ExecutionContext;

let guard: McpLimitGuard;
let settings: IMcpSettings;
const count = vi.fn<McpUsageService['count']>().mockResolvedValue();
beforeEach(() => {
  count.mockClear();
  settings = { isOn: true, closedTools: [], messageLimit: 600, version: 0 };
  const limiters: Pick<RateLimiterFactory, 'create'> = {
    create: (limit: IRateLimit) => new RateLimiterMemory(limit) as RateLimiterMemory & RateLimiterRedis,
  };
  const current: Pick<McpSettingsService, 'current'> = { current: () => Promise.resolve(settings) };
  const usage: Pick<McpUsageService, 'count'> = { count };
  guard = new McpLimitGuard(limiters as RateLimiterFactory, current as McpSettingsService, usage as McpUsageService);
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

const callOf = (name: string) => ({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: {} } });

it('answers nobody while the owner closed it, and counts what was asked', async () => {
  settings = { ...settings, isOn: false };
  await expect(guard.canActivate(requestOf('1.1.1.1', callOf('get_product')))).rejects.toMatchObject({
    ...{ code: 'unavailable', reason: 'MCP_CLOSED' },
  });
  await expect(guard.canActivate(requestOf('1.1.1.1', message))).rejects.toMatchObject({ reason: 'MCP_CLOSED' });
  expect(count.mock.calls).toEqual([['get_product', 'blocked']]);
});

it('follows a lower limit, and counts a call of a closed tool as blocked', async () => {
  settings = { ...settings, messageLimit: 2, closedTools: ['get_product'] };
  expect(await guard.canActivate(requestOf('1.1.1.1', [callOf('get_product'), callOf('search_products')]))).toBe(true);
  expect(count.mock.calls).toEqual([['get_product', 'blocked']]);
  await expect(guard.canActivate(requestOf('1.1.1.1', callOf('search_products')))).rejects.toMatchObject({
    code: 'rate_limited',
  });
  expect(count).toHaveBeenLastCalledWith('search_products', 'blocked');
});
