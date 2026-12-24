import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { parseCookie } from 'cookie';
import type { CookieOptions, Request, Response } from 'express';
import { z } from 'zod';
import type { Env } from '#platform/config/env.schema.js';

const NAME = 'google_auth_flow';
const LIFETIME_MS = 10 * 60_000;

const secret = z.string().min(1);
const flowSchema = z.object({
  challenge: z.object({ state: secret, nonce: secret, verifier: secret }),
  redirect: z.string(),
  locale: z.enum(['vi', 'en']),
});
type GoogleFlow = z.output<typeof flowSchema>;

const cookieSchema = z
  .string()
  .transform((text, context): unknown => {
    try {
      return JSON.parse(text);
    } catch {
      context.addIssue('This is not JSON.');
      return z.NEVER;
    }
  })
  .pipe(flowSchema);

/**
 * What the browser keeps while the person is at Google. It is not signed: whoever can write this cookie could as well
 * write a signed one of a sign-in they started themselves. So nothing in it is trusted: the state must match the address,
 * the nonce Google's signed answer, and the redirect is checked when it is used.
 */
@Injectable()
export class GoogleFlowCookie {
  private readonly options: CookieOptions;

  constructor(config: ConfigService<Env, true>) {
    const isHttps = config.get('SHOP_PUBLIC_URL', { infer: true }).startsWith('https:');
    this.options = { httpOnly: true, sameSite: 'lax', path: '/api/auth/google', secure: isHttps };
  }

  write(response: Response, flow: GoogleFlow): void {
    response.cookie(NAME, JSON.stringify(flow), { ...this.options, maxAge: LIFETIME_MS });
  }

  /** For one use: the browser forgets it, whatever comes next. */
  take(request: Request, response: Response): GoogleFlow | null {
    response.clearCookie(NAME, this.options);
    const flow = cookieSchema.safeParse(parseCookie(request.headers.cookie ?? '')[NAME]);
    return flow.success ? flow.data : null;
  }
}
