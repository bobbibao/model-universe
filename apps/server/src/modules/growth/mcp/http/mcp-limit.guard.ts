import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { RateLimiterRedis } from 'rate-limiter-flexible';
import { UnavailableError } from '#common/domain/errors.js';
import { RateLimitedError } from '#common/domain/rate-limited.error.js';
import { consumeRateLimit } from '#platform/http/consume-rate-limit.js';
import { RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';
import { McpSettingsService } from '../services/mcp-settings.service.js';
import { McpUsageService } from '../services/mcp-usage.service.js';

/** An assistant sends about three messages for a question, and many people can share its address. */
const WINDOW_MINUTES = 15;

interface IMessage {
  readonly method?: unknown;
  readonly params?: { readonly name?: unknown };
}

/** The tools that a request calls. Older clients may send several messages in one request. */
const toolsIn = (messages: readonly IMessage[]): string[] =>
  messages.flatMap((message) => {
    const name = message.method === 'tools/call' ? message.params?.name : undefined;
    return typeof name === 'string' ? [name] : [];
  });

/** Closed by the owner, or asked too often from one address. */
@Injectable()
export class McpLimitGuard implements CanActivate {
  private limiter: { readonly points: number; readonly of: RateLimiterRedis } | null = null;

  constructor(
    private readonly limiters: RateLimiterFactory,
    private readonly settings: McpSettingsService,
    private readonly usage: McpUsageService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { ip = 'unknown', body } = context.switchToHttp().getRequest<Request<unknown, unknown, unknown>>();
    const messages = (Array.isArray(body) ? body : [body ?? {}]) as readonly IMessage[];
    const { isOn, closedTools, messageLimit } = await this.settings.current();
    const tools = toolsIn(messages);
    if (!isOn) {
      this.countBlocked(tools);
      throw new UnavailableError('The shop does not answer assistants at the moment.', { reason: 'MCP_CLOSED' });
    }
    const waitSeconds = await consumeRateLimit(this.limiterOf(messageLimit), ip, Math.max(messages.length, 1));
    if (waitSeconds !== null) {
      this.countBlocked(tools);
      throw new RateLimitedError('Too many requests. Try again in a few minutes.', waitSeconds, 'TOO_MANY_REQUESTS');
    }
    // The protocol answers that there is no such tool.
    this.countBlocked(tools.filter((tool) => closedTools.includes(tool)));
    return true;
  }

  /** The counters stay when the limit changes. */
  private limiterOf(points: number): RateLimiterRedis {
    if (this.limiter?.points !== points)
      this.limiter = { points, of: this.limiters.create({ keyPrefix: 'mcp', points, duration: WINDOW_MINUTES * 60 }) };
    return this.limiter.of;
  }

  private countBlocked(tools: readonly string[]): void {
    for (const tool of tools) void this.usage.count(tool, 'blocked');
  }
}
