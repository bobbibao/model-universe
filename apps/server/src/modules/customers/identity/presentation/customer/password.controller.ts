import { Body, Controller, HttpCode, Ip, Post, Req, Res } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public, SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { LimitRequests } from '#platform/http/request-limit.decorator.js';
import { ChangePasswordCommand } from '../../application/passwords/commands/change-password/change-password.command.js';
import { RequestPasswordResetCommand } from '../../application/passwords/commands/request-password-reset/request-password-reset.command.js';
import { ResetPasswordCommand } from '../../application/passwords/commands/reset-password/reset-password.command.js';
import {
  type ChangePasswordDto,
  changePasswordSchema,
  type ForgotPasswordDto,
  forgotPasswordSchema,
  type ResetPasswordDto,
  resetPasswordSchema,
} from '../dto/password.dto.js';
import { SessionCookies } from '../session.cookies.js';

@ApiTags('identity')
@Controller({ path: 'auth', version: '1' })
export class PasswordController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly cookies: SessionCookies,
  ) {}

  @Public()
  @LimitRequests({ name: 'forgot-password', max: 10 })
  @Post('forgot-password')
  @HttpCode(204)
  @ApiOperation({ summary: 'Email a link to set a new password; the same answer when the address has no account' })
  @ApiNoContentResponse()
  forgot(@Body({ schema: forgotPasswordSchema }) { email, locale }: ForgotPasswordDto): Promise<void> {
    return this.commandBus.execute(new RequestPasswordResetCommand(email, locale));
  }

  @Public()
  @LimitRequests({ name: 'reset-password', max: 30 })
  @Post('reset-password')
  @HttpCode(204)
  @ApiOperation({ summary: 'Set a new password with the token of the link; ends every session of the account' })
  @ApiNoContentResponse()
  async reset(
    @Body({ schema: resetPasswordSchema }) { token, password }: ResetPasswordDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.commandBus.execute(new ResetPasswordCommand(token, password));
    this.cookies.clear(response, 'shop');
  }

  @SignedIn()
  @Post('change-password')
  @HttpCode(204)
  @ApiOperation({ summary: 'Replace the password of the signed-in person and sign them out in every other browser' })
  @ApiNoContentResponse()
  change(
    @CurrentActor() { userId }: IActor,
    @Body({ schema: changePasswordSchema }) { oldPassword, newPassword }: ChangePasswordDto,
    @Req() request: Request,
    @Ip() sourceIp: string,
  ): Promise<void> {
    const own = [this.cookies.read(request, 'shop'), this.cookies.read(request, 'admin')].filter(
      (token) => token !== undefined,
    );
    return this.commandBus.execute(new ChangePasswordCommand(userId, oldPassword, newPassword, own, sourceIp));
  }
}
