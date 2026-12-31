import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { accountReferredEvent } from '#events/identity.events.js';
import type { Account } from '../../../../domain/account.entity.js';
import { hashEmailToken } from '../../../../domain/email-proof.policy.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../../accounts/account.repository.interface.js';
import {
  EMAIL_VERIFICATION_REPOSITORY,
  type IEmailVerificationRepository,
} from '../../email-verification.repository.interface.js';
import { type IPasswordHasher, PASSWORD_HASHER } from '../../../passwords/password-hasher.interface.js';
import { RegisterAccountCommand } from './register-account.command.js';

@CommandHandler(RegisterAccountCommand)
export class RegisterAccountHandler implements ICommandHandler<RegisterAccountCommand> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(EMAIL_VERIFICATION_REPOSITORY) private readonly verifications: IEmailVerificationRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: IPasswordHasher,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** The token is used up in the transaction that adds the account, so a second call creates nothing. */
  async execute({ registration }: RegisterAccountCommand): Promise<Account> {
    const { registrationToken, password, ...person } = registration;
    const passwordHash = await this.passwords.hash(password);
    return this.unitOfWork.run(async (transaction) => {
      const verification = await this.verifications.lockBySignUpToken(hashEmailToken(registrationToken), transaction);
      if (!verification) {
        throw new InvalidRequestError('The sign-up took too long. Verify the email address again.', {
          reason: 'REGISTRATION_EXPIRED',
        });
      }
      const account = await this.accounts.add({ ...person, email: verification.email, passwordHash }, transaction);
      if (!account) throw new ConflictError('This email address already has an account.', { reason: 'EMAIL_TAKEN' });
      await this.verifications.remove(verification.id, transaction);
      const { referralCode } = person;
      if (referralCode) {
        const referred = accountReferredEvent.of({ userId: account.props.id, code: referralCode });
        await this.events.publish([referred], { transaction });
      }
      return account;
    });
  }
}
