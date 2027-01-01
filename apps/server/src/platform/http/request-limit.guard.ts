import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { RateLimiterRedis } from 'rate-limiter-flexible';
import { RateLimitedError } from '#common/domain/rate-limited.error.js';
import { consumeRateLimit } from './consume-rate-limit.js';
import { RateLimiterFactory } from './rate-limiter.factory.js';

export const REQUEST_LIMIT_METADATA = 'mu:request-limit';

export interface IRequestLimit {
  /** Routes with the same name share the count. */
  readonly name: string;
  /** Per visitor's address in 15 minutes, successful requests included. */
  readonly max: number;
}

const WINDOW_SECONDS = 15 * 60;

@Injectable()
export class RequestLimitGuard implements CanActivate {
  private readonly limiters = new Map<string, RateLimiterRedis>();

  constructor(
    private readonly reflector: Reflector,
    private readonly factory: RateLimiterFactory,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const limit = this.reflector.get<IRequestLimit>(REQUEST_LIMIT_METADATA, context.getHandler());
    const { ip = 'unknown' } = context.switchToHttp().getRequest<Request>();
    const waitSeconds = await consumeRateLimit(this.limiterOf(limit), ip);
    if (waitSeconds !== null) {
      throw new RateLimitedError('Too many requests. Try again in a few minutes.', waitSeconds, 'TOO_MANY_REQUESTS');
    }
    return true;
  }

  private limiterOf({ name, max }: IRequestLimit): RateLimiterRedis {
    const existing = this.limiters.get(name);
    if (existing) return existing;
    const limiter = this.factory.create({ keyPrefix: `request-${name}`, points: max, duration: WINDOW_SECONDS });
    this.limiters.set(name, limiter);
    return limiter;
  }
}
