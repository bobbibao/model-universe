import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { hashEmailToken } from '../../../../domain/registration/email-proof.policy.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../../accounts/ports/account.repository.interface.js';
import {
  EMAIL_VERIFICATION_REPOSITORY,
  type IEmailVerificationRepository,
} from '../../../registration/ports/email-verification.repository.interface.js';
import { type IPasswordHasher, PASSWORD_HASHER } from '../../ports/password-hasher.interface.js';
import { ResetPasswordCommand } from './reset-password.command.js';

@CommandHandler(ResetPasswordCommand)
export class ResetPasswordHandler implements ICommandHandler<ResetPasswordCommand> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(EMAIL_VERIFICATION_REPOSITORY) private readonly verifications: IEmailVerificationRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: IPasswordHasher,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** The link is used up in the transaction that changes the password, so it works once. */
  async execute({ token, password }: ResetPasswordCommand): Promise<void> {
    const passwordHash = await this.passwords.hash(password);
    await this.unitOfWork.run(async (transaction) => {
      const verification = await this.verifications.lockByResetToken(hashEmailToken(token), transaction);
      const hasReset =
        verification !== null && (await this.accounts.resetPassword(verification.email, passwordHash, transaction));
      if (!hasReset) {
        throw new InvalidRequestError('The link is wrong or has expired. Ask for a new one.', {
          reason: 'RESET_LINK_INVALID',
        });
      }
      await this.verifications.remove(verification.id, transaction);
    });
  }
}
