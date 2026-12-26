import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { InvalidRequestError } from '#common/domain/errors.js';
import {
  createEmailToken,
  hashEmailToken,
  SIGN_UP_CODE_MAX_ATTEMPTS,
  signUpTokenExpiry,
} from '../../../../domain/registration/email-proof.policy.js';
import {
  EMAIL_VERIFICATION_REPOSITORY,
  type IEmailVerificationRepository,
} from '../../ports/email-verification.repository.interface.js';
import { type IPasswordHasher, PASSWORD_HASHER } from '../../../passwords/ports/password-hasher.interface.js';
import { VerifySignUpCodeCommand } from './verify-sign-up-code.command.js';

@CommandHandler(VerifySignUpCodeCommand)
export class VerifySignUpCodeHandler implements ICommandHandler<VerifySignUpCodeCommand> {
  constructor(
    @Inject(EMAIL_VERIFICATION_REPOSITORY) private readonly verifications: IEmailVerificationRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: IPasswordHasher,
  ) {}

  /** A second call with the right code gives a new token; the earlier one ends. */
  async execute({ email, code }: VerifySignUpCodeCommand): Promise<{ readonly registrationToken: string }> {
    const now = new Date();
    const verification = await this.verifications.find(email, 'REGISTER');
    if (!verification) throw new InvalidRequestError('Ask for a code first.', { reason: 'CODE_NOT_REQUESTED' });
    if (verification.expiresAt <= now) {
      throw new InvalidRequestError('The code has expired. Ask for a new one.', { reason: 'CODE_EXPIRED' });
    }
    if (!(await this.verifications.takeAttempt(verification.id, SIGN_UP_CODE_MAX_ATTEMPTS))) {
      throw new InvalidRequestError('Too many wrong codes. Ask for a new one.', { reason: 'TOO_MANY_CODE_ATTEMPTS' });
    }
    if (!(await this.passwords.verify(code, verification.secretHash))) {
      throw new InvalidRequestError('The code is wrong.', { reason: 'WRONG_CODE' });
    }
    const registrationToken = createEmailToken();
    await this.verifications.allowSignUp(verification.id, hashEmailToken(registrationToken), signUpTokenExpiry(now));
    return { registrationToken };
  }
}
