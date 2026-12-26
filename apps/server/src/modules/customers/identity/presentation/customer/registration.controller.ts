import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '#platform/auth/access.decorator.js';
import { RegisterAccountCommand } from '../../application/registration/commands/register-account/register-account.command.js';
import { RequestSignUpCodeCommand } from '../../application/registration/commands/request-sign-up-code/request-sign-up-code.command.js';
import { VerifySignUpCodeCommand } from '../../application/registration/commands/verify-sign-up-code/verify-sign-up-code.command.js';
import type { IAccountProps } from '../../domain/accounts/account.entity.js';
import {
  type RegisterDto,
  registeredResponseSchema,
  registerSchema,
  type RequestSignUpCodeDto,
  requestSignUpCodeSchema,
  signUpTokenResponseSchema,
  type VerifySignUpCodeDto,
  verifySignUpCodeSchema,
} from '../dto/registration.dto.js';
import { LimitRequests } from '#platform/http/request-limit.decorator.js';

@ApiTags('identity')
@Public()
@Controller({ path: 'auth/register', version: '1' })
export class RegistrationController {
  constructor(private readonly commandBus: CommandBus) {}

  @Post('request-otp')
  @LimitRequests({ name: 'sign-up-code', max: 20 })
  @HttpCode(204)
  @ApiOperation({ summary: 'Step 1 of signing up: email a six-digit code' })
  @ApiNoContentResponse()
  requestCode(@Body({ schema: requestSignUpCodeSchema }) { email }: RequestSignUpCodeDto): Promise<void> {
    return this.commandBus.execute(new RequestSignUpCodeCommand(email));
  }

  @Post('verify-otp')
  @LimitRequests({ name: 'sign-up-verify', max: 60 })
  @HttpCode(200)
  @ApiOperation({ summary: 'Step 2 of signing up: exchange the code for a token that is valid for 15 minutes' })
  @ApiOkResponse({ standardSchema: signUpTokenResponseSchema })
  verifyCode(
    @Body({ schema: verifySignUpCodeSchema }) { email, otp }: VerifySignUpCodeDto,
  ): Promise<{ readonly registrationToken: string }> {
    return this.commandBus.execute(new VerifySignUpCodeCommand(email, otp));
  }

  @Post()
  @LimitRequests({ name: 'sign-up', max: 30 })
  @ApiOperation({ summary: 'Step 3 of signing up: create the account; the person signs in afterwards' })
  @ApiCreatedResponse({ standardSchema: registeredResponseSchema })
  async register(
    @Body({ schema: registerSchema }) registration: RegisterDto,
  ): Promise<{ readonly user: IAccountProps }> {
    const account = await this.commandBus.execute(new RegisterAccountCommand(registration));
    return { user: account.props };
  }
}
