import { Controller, Get, Inject, Post, Req, Res, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from '#platform/auth/access.decorator.js';
import { LimitRequests } from '#platform/http/request-limit.decorator.js';
import { AUTHORIZATION_SERVER_PATH } from '#platform/http/well-known-paths.js';
import {
  AUTHORIZATION_SERVER,
  type IAuthorizationServer,
} from '../../application/ports/authorization-server.interface.js';

/**
 * The addresses applications use to sign in (OAuth 2.1). The library reads and answers these requests itself; the
 * standards describe them, so the OpenAPI document leaves them out.
 */
@ApiExcludeController()
@Public()
@Controller({ version: VERSION_NEUTRAL })
export class AuthorizationServerController {
  constructor(@Inject(AUTHORIZATION_SERVER) private readonly server: IAuthorizationServer) {}

  @Get([AUTHORIZATION_SERVER_PATH, 'oauth/jwks'])
  describe(@Req() request: Request, @Res() response: Response): Promise<void> {
    return this.server.handle({ request, response });
  }

  /** A person arrives from an application, and comes back here with the answer of the consent page. */
  @Get(['oauth/authorize', 'oauth/authorize/:requestId'])
  @LimitRequests({ name: 'oauth-authorize', max: 60 })
  authorize(@Req() request: Request, @Res() response: Response): Promise<void> {
    return this.server.handle({ request, response });
  }

  /** Everybody who uses Claude or ChatGPT on the web shares the addresses of these companies. */
  @Post(['oauth/token', 'oauth/revoke'])
  @LimitRequests({ name: 'oauth-token', max: 300 })
  exchange(@Req() request: Request, @Res() response: Response): Promise<void> {
    return this.server.handle({ request, response });
  }
}
