import { Body, Controller, Get, Header, HttpCode, Ip, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from '#platform/auth/access.decorator.js';
import type { Env } from '#platform/config/env.schema.js';
import {
  BeginSecondFactorSetupCommand,
  type ISecondFactorSetup,
} from '../../application/second-factor/commands/begin-second-factor-setup/begin-second-factor-setup.command.js';
import { ConfirmSecondFactorSetupCommand } from '../../application/second-factor/commands/confirm-second-factor-setup/confirm-second-factor-setup.command.js';
import { SignInAdminCommand } from '../../application/sessions/commands/sign-in-admin/sign-in-admin.command.js';
import { SignOutCommand } from '../../application/sessions/commands/sign-out/sign-out.command.js';
import { StepUpCommand } from '../../application/second-factor/commands/step-up/step-up.command.js';
import { GetActiveSessionQuery } from '../../application/sessions/queries/get-active-session/get-active-session.query.js';
import type { IAccountProps } from '../../domain/accounts/account.entity.js';
import {
  confirmedSecondFactorResponseSchema,
  type ConfirmSecondFactorDto,
  confirmSecondFactorSchema,
  currentAdminResponseSchema,
  secondFactorSetupResponseSchema,
  signedInAdminResponseSchema,
  type SignInAdminDto,
  signInAdminSchema,
  type StepUpDto,
  steppedUpResponseSchema,
  stepUpSchema,
} from '../dto/admin-session.dto.js';
import { SessionCookies } from '../session.cookies.js';

/** Signing in at the admin site: password and a second factor, for staff and admins only. */
@ApiTags('identity')
@Public()
@Controller({ path: 'admin/auth', version: '1' })
export class AdminSessionController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly cookies: SessionCookies,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Post('login')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Sign in; 403 SECOND_FACTOR_REQUIRED asks for the code, SECOND_FACTOR_SETUP_REQUIRED for an app',
  })
  @ApiOkResponse({ standardSchema: signedInAdminResponseSchema })
  async signIn(
    @Body({ schema: signInAdminSchema }) { email, password, code }: SignInAdminDto,
    @Ip() sourceIp: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ readonly user: IAccountProps }> {
    const { account, sessionToken, expiresAt } = await this.commandBus.execute(
      new SignInAdminCommand(email, password, code, sourceIp),
    );
    this.cookies.write(response, 'admin', sessionToken, expiresAt);
    return { user: account.props };
  }

  @Post('second-factor/setup')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Add an authenticator app, or replace the current one with a code of it' })
  @ApiOkResponse({ standardSchema: secondFactorSetupResponseSchema })
  beginSetup(
    @Body({ schema: signInAdminSchema }) { email, password, code }: SignInAdminDto,
    @Ip() sourceIp: string,
  ): Promise<ISecondFactorSetup> {
    return this.commandBus.execute(new BeginSecondFactorSetupCommand(email, password, code, sourceIp));
  }

  @Post('second-factor/confirm')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Turn the new app on with its first code: signs in and gives the recovery codes, once' })
  @ApiOkResponse({ standardSchema: confirmedSecondFactorResponseSchema })
  async confirmSetup(
    @Body({ schema: confirmSecondFactorSchema }) { email, password, code }: ConfirmSecondFactorDto,
    @Ip() sourceIp: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ readonly user: IAccountProps; readonly recoveryCodes: readonly string[] }> {
    const { account, sessionToken, expiresAt, recoveryCodes } = await this.commandBus.execute(
      new ConfirmSecondFactorSetupCommand(email, password, code, sourceIp),
    );
    this.cookies.write(response, 'admin', sessionToken, expiresAt);
    return { user: account.props, recoveryCodes };
  }

  @Post('step-up')
  @HttpCode(200)
  @ApiOperation({ summary: 'Enter the password again before something that needs it' })
  @ApiOkResponse({ standardSchema: steppedUpResponseSchema })
  async stepUp(
    @Body({ schema: stepUpSchema }) { password }: StepUpDto,
    @Ip() sourceIp: string,
    @Req() request: Request,
  ): Promise<{ readonly steppedUpAt: Date; readonly validSeconds: number }> {
    // An empty token belongs to nobody, so a request without a cookie is answered with 401.
    const token = this.cookies.read(request, 'admin') ?? '';
    const steppedUpAt = await this.commandBus.execute(new StepUpCommand(token, password, sourceIp));
    return { steppedUpAt, validSeconds: this.config.get('STEP_UP_MAX_AGE_SECONDS', { infer: true }) };
  }

  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'End this session; the same answer when there is none' })
  @ApiNoContentResponse()
  async signOut(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<void> {
    const token = this.cookies.read(request, 'admin');
    if (token) await this.commandBus.execute(new SignOutCommand(token));
    this.cookies.clear(response, 'admin');
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Who is signed in to the admin site; null for nobody' })
  @ApiOkResponse({ standardSchema: currentAdminResponseSchema })
  async me(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = this.cookies.read(request, 'admin');
    const session = token ? await this.queryBus.execute(new GetActiveSessionQuery(token, 'admin')) : null;
    if (!session?.account.isBackOffice) {
      if (token) this.cookies.clear(response, 'admin');
      return { user: null, isOwner: false, scopes: [] };
    }
    const { account } = session;
    const ownerEmail = this.config.get('ADMIN_EMAIL', { infer: true });
    return { user: account.props, isOwner: account.isOwner(ownerEmail), scopes: account.grantedScopes(ownerEmail) };
  }
}
