import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import {
  createEmailToken,
  hashEmailToken,
  RESET_LINK_MINUTES,
  resetLinkExpiry,
  secondsUntilResend,
} from '../../../../domain/registration/email-proof.policy.js';
import {
  ACCOUNT_MAILER,
  type IAccountMailer,
  type MailLocale,
} from '../../../accounts/ports/account-mailer.interface.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../../accounts/ports/account.repository.interface.js';
import {
  EMAIL_VERIFICATION_REPOSITORY,
  type IEmailVerificationRepository,
} from '../../../registration/ports/email-verification.repository.interface.js';
import { RequestPasswordResetCommand } from './request-password-reset.command.js';

@CommandHandler(RequestPasswordResetCommand)
export class RequestPasswordResetHandler implements ICommandHandler<RequestPasswordResetCommand> {
  private readonly logger = new Logger(RequestPasswordResetHandler.name);

  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(EMAIL_VERIFICATION_REPOSITORY) private readonly verifications: IEmailVerificationRepository,
    @Inject(ACCOUNT_MAILER) private readonly mailer: IAccountMailer,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** Neither the answer nor its time tells whether the address has an account, so nobody waits for the mail server. */
  async execute({ email, locale }: RequestPasswordResetCommand): Promise<void> {
    const token = createEmailToken();
    const id = await this.unitOfWork.run(async (transaction) => {
      const now = new Date();
      const latest = await this.verifications.lock(email, 'RESET_PASSWORD', transaction);
      const credentials = await this.accounts.findCredentials(email);
      if (!credentials?.account.props.isActive || secondsUntilResend(latest?.sentAt, now) > 0) return null;
      return this.verifications.replace(
        { email, purpose: 'RESET_PASSWORD', secretHash: hashEmailToken(token), expiresAt: resetLinkExpiry(now) },
        transaction,
      );
    });
    if (id !== null) void this.sendLink(id, email, token, locale);
  }

  private async sendLink(id: number, email: string, token: string, locale: MailLocale): Promise<void> {
    try {
      await this.mailer.sendPasswordResetLink(email, token, RESET_LINK_MINUTES, locale);
    } catch (error) {
      this.logger.error('The email with a password reset link was not sent.', error);
      // The link never arrived: without it the person may ask again at once.
      await this.verifications.remove(id).catch((failure: unknown) => {
        this.logger.error(failure);
      });
    }
  }
}
