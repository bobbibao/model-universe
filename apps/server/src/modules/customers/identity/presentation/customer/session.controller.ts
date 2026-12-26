import { Body, Controller, Get, Header, HttpCode, Ip, Post, Req, Res } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from '#platform/auth/access.decorator.js';
import { SignInCommand } from '../../application/sessions/commands/sign-in/sign-in.command.js';
import { SignOutCommand } from '../../application/sessions/commands/sign-out/sign-out.command.js';
import { GetActiveSessionQuery } from '../../application/sessions/queries/get-active-session/get-active-session.query.js';
import {
  GetSignInProvidersQuery,
  type ISignInProviders,
} from '../../application/google-sign-in/queries/get-sign-in-providers/get-sign-in-providers.query.js';
import type { IAccountProps } from '../../domain/accounts/account.entity.js';
import { signInProvidersResponseSchema } from '../dto/google-sign-in.dto.js';
import {
  currentSessionResponseSchema,
  signedInResponseSchema,
  type SignInDto,
  signInSchema,
} from '../dto/session.dto.js';
import { SessionCookies } from '../session.cookies.js';

@ApiTags('identity')
@Public()
@Controller({ path: 'auth', version: '1' })
export class SessionController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly cookies: SessionCookies,
  ) {}

  @Get('providers')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'The other ways to sign in that the sign-in page can offer' })
  @ApiOkResponse({ standardSchema: signInProvidersResponseSchema })
  providers(): Promise<ISignInProviders> {
    return this.queryBus.execute(new GetSignInProvidersQuery());
  }

  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Sign in to the shop with email and password; sets the session cookie' })
  @ApiOkResponse({ standardSchema: signedInResponseSchema })
  async signIn(
    @Body({ schema: signInSchema }) { email, password }: SignInDto,
    @Ip() sourceIp: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ readonly user: IAccountProps }> {
    const { account, sessionToken, expiresAt } = await this.commandBus.execute(
      new SignInCommand(email, password, sourceIp),
    );
    this.cookies.write(response, 'shop', sessionToken, expiresAt);
    return { user: account.props };
  }

  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'End this session; the same answer when there is none' })
  @ApiNoContentResponse()
  async signOut(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<void> {
    const token = this.cookies.read(request, 'shop');
    if (token) await this.commandBus.execute(new SignOutCommand(token));
    this.cookies.clear(response, 'shop');
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Who is signed in to the shop; null for a guest' })
  @ApiOkResponse({ standardSchema: currentSessionResponseSchema })
  async me(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ readonly user: IAccountProps | null }> {
    const token = this.cookies.read(request, 'shop');
    const session = token ? await this.queryBus.execute(new GetActiveSessionQuery(token, 'shop')) : null;
    if (token && !session) this.cookies.clear(response, 'shop');
    return { user: session?.account.props ?? null };
  }
}
