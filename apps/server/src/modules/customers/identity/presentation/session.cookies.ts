import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { parseCookie } from 'cookie';
import type { CookieOptions, Request, Response } from 'express';
import { ADMIN_COOKIE, SHOP_COOKIE } from '#platform/auth/session-cookies.js';
import type { Env } from '#platform/config/env.schema.js';
import type { SessionAudience } from '../domain/session.policy.js';

const COOKIE_NAMES = { shop: SHOP_COOKIE, admin: ADMIN_COOKIE } as const satisfies Record<SessionAudience, string>;

@Injectable()
export class SessionCookies {
  private readonly shopOptions: CookieOptions;

  constructor(config: ConfigService<Env, true>) {
    const isHttps = config.get('SHOP_PUBLIC_URL', { infer: true }).startsWith('https:');
    this.shopOptions = { httpOnly: true, sameSite: 'lax', path: '/', secure: isHttps };
  }

  read(request: Request, audience: SessionAudience): string | undefined {
    return parseCookie(request.headers.cookie ?? '')[COOKIE_NAMES[audience]];
  }

  writeShop(response: Response, token: string, expires: Date): void {
    response.cookie(COOKIE_NAMES.shop, token, { ...this.shopOptions, expires });
  }

  clearShop(response: Response): void {
    response.clearCookie(COOKIE_NAMES.shop, this.shopOptions);
  }
}
