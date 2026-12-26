import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { parseCookie } from 'cookie';
import type { CookieOptions, Request, Response } from 'express';
import { ADMIN_COOKIE, SHOP_COOKIE } from '#platform/auth/session-cookies.js';
import type { Env } from '#platform/config/env.schema.js';
import type { SessionAudience } from '../domain/sessions/session.policy.js';

const COOKIE_NAMES = { shop: SHOP_COOKIE, admin: ADMIN_COOKIE } as const satisfies Record<SessionAudience, string>;

@Injectable()
export class SessionCookies {
  private readonly options: Record<SessionAudience, CookieOptions>;

  constructor(config: ConfigService<Env, true>) {
    const isHttps = config.get('SHOP_PUBLIC_URL', { infer: true }).startsWith('https:');
    this.options = {
      shop: { httpOnly: true, sameSite: 'lax', path: '/', secure: isHttps },
      // Browsers accept the `__Host-` prefix only with `secure`; they allow that on http://localhost too.
      admin: { httpOnly: true, sameSite: 'strict', path: '/', secure: true },
    };
  }

  read(request: Request, audience: SessionAudience): string | undefined {
    return parseCookie(request.headers.cookie ?? '')[COOKIE_NAMES[audience]];
  }

  write(response: Response, audience: SessionAudience, token: string, expires: Date): void {
    response.cookie(COOKIE_NAMES[audience], token, { ...this.options[audience], expires });
  }

  clear(response: Response, audience: SessionAudience): void {
    response.clearCookie(COOKIE_NAMES[audience], this.options[audience]);
  }
}
