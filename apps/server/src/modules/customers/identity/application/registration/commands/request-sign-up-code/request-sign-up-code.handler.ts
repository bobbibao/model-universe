import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, UnavailableError } from '#common/domain/errors.js';
import { RateLimitedError } from '#common/domain/rate-limited.error.js';
import {
  createSignUpCode,
  secondsUntilResend,
  SIGN_UP_CODE_MINUTES,
  signUpCodeExpiry,
} from '../../../../domain/registration/email-proof.policy.js';
import { ACCOUNT_MAILER, type IAccountMailer } from '../../../accounts/ports/account-mailer.interface.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../../accounts/ports/account.repository.interface.js';
import {
  EMAIL_VERIFICATION_REPOSITORY,
  type IEmailVerificationRepository,
} from '../../ports/email-verification.repository.interface.js';
import { type IPasswordHasher, PASSWORD_HASHER } from '../../../passwords/ports/password-hasher.interface.js';
import { RequestSignUpCodeCommand } from './request-sign-up-code.command.js';

@CommandHandler(RequestSignUpCodeCommand)
export class RequestSignUpCodeHandler implements ICommandHandler<RequestSignUpCodeCommand> {
  private readonly logger = new Logger(RequestSignUpCodeHandler.name);

  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(EMAIL_VERIFICATION_REPOSITORY) private readonly verifications: IEmailVerificationRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: IPasswordHasher,
    @Inject(ACCOUNT_MAILER) private readonly mailer: IAccountMailer,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute({ email }: RequestSignUpCodeCommand): Promise<void> {
    if (await this.accounts.findCredentials(email)) {
      throw new ConflictError('This email address already has an account.', { reason: 'EMAIL_TAKEN' });
    }
    const code = createSignUpCode();
    const secretHash = await this.passwords.hash(code);
    const id = await this.unitOfWork.run(async (transaction) => {
      const now = new Date();
      const latest = await this.verifications.lock(email, 'REGISTER', transaction);
      const waitSeconds = secondsUntilResend(latest?.sentAt, now);
      if (waitSeconds > 0) {
        throw new RateLimitedError(
          'A code was sent a moment ago. Wait before asking again.',
          waitSeconds,
          'CODE_JUST_SENT',
        );
      }
      return this.verifications.replace(
        { email, purpose: 'REGISTER', secretHash, expiresAt: signUpCodeExpiry(now) },
        transaction,
      );
    });
    try {
      await this.mailer.sendSignUpCode(email, code, SIGN_UP_CODE_MINUTES);
    } catch (error) {
      // The code never arrived: without it the person may ask again at once.
      await this.verifications.remove(id);
      this.logger.error('The email with a sign-up code was not sent.', error);
      throw new UnavailableError('The email with the code could not be sent. Try again later.', {
        reason: 'OTP_EMAIL_FAILED',
      });
    }
  }
}
