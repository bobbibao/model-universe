import { Controller, Get, Header, Logger, Query, Redirect, Req, Res, VERSION_NEUTRAL } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { DomainError } from '#common/domain/domain.error.js';
import { Public } from '#platform/auth/access.decorator.js';
import { LimitRequests } from '#platform/http/request-limit.decorator.js';
import { FinishGoogleSignInCommand } from '../../application/google-sign-in/commands/finish-google-sign-in/finish-google-sign-in.command.js';
import { StartGoogleSignInCommand } from '../../application/google-sign-in/commands/start-google-sign-in/start-google-sign-in.command.js';
import { safeRedirect } from '../../domain/google-sign-in/google-sign-in.policy.js';
import {
  type GoogleCallbackDto,
  googleCallbackSchema,
  type StartGoogleSignInDto,
  startGoogleSignInSchema,
} from '../dto/google-sign-in.dto.js';
import { GoogleFlowCookie } from '../google-flow.cookie.js';
import { SessionCookies } from '../session.cookies.js';

interface IRedirect {
  readonly url: string;
}

/**
 * The browser itself comes here, so a failure is a page of the shop and never an error body. Redirects into the shop are
 * paths: the browser keeps the address it used, and no proxy header can change it. The callback URL is registered at
 * Google, so these routes have no version.
 */
@ApiTags('identity')
@Public()
@Controller({ path: 'auth/google', version: VERSION_NEUTRAL })
export class GoogleSignInController {
  private readonly logger = new Logger(GoogleSignInController.name);

  constructor(
    private readonly commandBus: CommandBus,
    private readonly flowCookie: GoogleFlowCookie,
    private readonly sessionCookies: SessionCookies,
  ) {}

  @LimitRequests({ name: 'google-start', max: 30 })
  @Get()
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Redirect()
  @ApiOperation({ summary: 'Send the browser to Google to choose an account' })
  @ApiFoundResponse({ description: 'To Google, or back to the sign-in page when Google is not available.' })
  async start(
    @Query({ schema: startGoogleSignInSchema }) { locale = 'vi', redirect = '' }: StartGoogleSignInDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<IRedirect> {
    try {
      const { url, challenge } = await this.commandBus.execute(new StartGoogleSignInCommand());
      this.flowCookie.write(response, { challenge, redirect: safeRedirect(redirect, ''), locale });
      return { url };
    } catch (error) {
      this.report(error);
      return { url: `/${locale}/auth/signin?google=unavailable` };
    }
  }

  @LimitRequests({ name: 'google-callback', max: 30 })
  @Get('callback')
  @Header('Cache-Control', 'no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Redirect()
  @ApiOperation({ summary: 'Google sends the browser back: open a shop session, whatever the role of the account' })
  @ApiFoundResponse({ description: 'To the page the person came from, or back to the sign-in page after a failure.' })
  async finish(
    @Query({ schema: googleCallbackSchema }) { state = '', code = '' }: GoogleCallbackDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<IRedirect> {
    const flow = this.flowCookie.take(request, response);
    try {
      const { sessionToken, expiresAt } = await this.commandBus.execute(
        new FinishGoogleSignInCommand(flow?.challenge ?? null, state, code),
      );
      this.sessionCookies.write(response, 'shop', sessionToken, expiresAt);
      return { url: safeRedirect(flow?.redirect ?? '', `/${flow?.locale ?? 'vi'}/`) };
    } catch (error) {
      this.report(error);
      return { url: '/vi/auth/signin?google=failed' };
    }
  }

  /** Only our own name for the failure: its message or cause could quote a code, a token or an email address. */
  private report(error: unknown): void {
    const reason = error instanceof DomainError ? error.reason : error instanceof Error ? error.name : 'unknown';
    this.logger.warn(`Signing in with Google failed: ${reason}`);
  }
}
