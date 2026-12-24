import { createHash, timingSafeEqual } from 'node:crypto';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { UnauthorizedError, UnavailableError } from '#common/domain/errors.js';
import type { Env } from '#platform/config/env.schema.js';

/** Hashed first: neither the length nor the text of the token can be read from the time it takes. */
const isSame = (left: string, right: string): boolean => {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(left), digest(right));
};

/** The Agent API is only for the shop agent, which has `AGENT_API_TOKEN`. */
@Injectable()
export class AgentTokenGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Env, true>) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get('AGENT_API_TOKEN', { infer: true });
    if (expected === undefined) throw new UnavailableError('Agent API is not configured (AGENT_API_TOKEN is not set)');
    const header = context.switchToHttp().getRequest<Request>().header('Authorization') ?? '';
    const token = /^Bearer\s+(.+)$/i.exec(header)?.[1]?.trim() ?? '';
    if (!isSame(token, expected)) throw new UnauthorizedError('Invalid or missing service token');
    return true;
  }
}
