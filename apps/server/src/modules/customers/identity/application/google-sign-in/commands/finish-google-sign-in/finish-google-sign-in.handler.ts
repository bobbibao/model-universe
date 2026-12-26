import { randomBytes } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import type { Account } from '../../../../domain/accounts/account.entity.js';
import { isMailboxOfGoogle } from '../../../../domain/google-sign-in/google-sign-in.policy.js';
import {
  ACCOUNT_REPOSITORY,
  type IAccountRepository,
  type ICredentials,
} from '../../../accounts/ports/account.repository.interface.js';
import {
  GOOGLE_IDENTITY_PROVIDER,
  type IGoogleIdentity,
  type IGoogleIdentityProvider,
} from '../../ports/google-identity-provider.interface.js';
import { type IPasswordHasher, PASSWORD_HASHER } from '../../../passwords/ports/password-hasher.interface.js';
import { type IOpenedSession, SessionOpener } from '../../../sessions/services/session.opener.js';
import { FinishGoogleSignInCommand } from './finish-google-sign-in.command.js';

const UNKNOWN_FIRST_NAME = 'Khách hàng';

const refuseLocked = ({ props }: Account): void => {
  if (!props.isActive) throw new ForbiddenError('This account is locked.', { reason: 'ACCOUNT_LOCKED' });
};

@CommandHandler(FinishGoogleSignInCommand)
export class FinishGoogleSignInHandler implements ICommandHandler<FinishGoogleSignInCommand> {
  constructor(
    @Inject(GOOGLE_IDENTITY_PROVIDER) private readonly google: IGoogleIdentityProvider,
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: IPasswordHasher,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly sessions: SessionOpener,
  ) {}

  async execute({ challenge, state, code }: FinishGoogleSignInCommand): Promise<IOpenedSession> {
    if (challenge?.state !== state || !code) {
      throw new InvalidRequestError('This sign-in was not started here or took too long.', {
        reason: 'GOOGLE_SIGN_IN_EXPIRED',
      });
    }
    const identity = await this.google.identify(code, challenge);
    const { account, sessionVersion } =
      (await this.accounts.findCredentialsByGoogleSubject(identity.subject)) ?? (await this.connect(identity));
    refuseLocked(account);
    return this.sessions.open(account, sessionVersion, 'shop');
  }

  /** The first sign-in of this identity: with the account of the same email address, or with a new one. */
  private async connect(identity: IGoogleIdentity): Promise<ICredentials> {
    const existing = await this.accounts.findCredentials(identity.email);
    if (!existing) {
      await this.addCustomer(identity);
    } else if (!isMailboxOfGoogle(identity.email, identity.workspaceDomain)) {
      throw new ConflictError('This email address has an account. Sign in with the password.', {
        reason: 'EMAIL_TAKEN',
      });
    } else {
      refuseLocked(existing.account);
      await this.accounts.linkGoogleSubject(existing.account.props.id, identity.subject);
    }
    // Asked again, because a parallel sign-in may have been faster: with the same identity both get in, but an account
    // never changes from one identity to another.
    const connected = await this.accounts.findCredentialsByGoogleSubject(identity.subject);
    if (!connected) {
      throw new ConflictError('This Google account does not belong to the account with its email address.', {
        reason: 'GOOGLE_ACCOUNT_NOT_LINKED',
      });
    }
    return connected;
  }

  private async addCustomer({ subject, email, firstName, lastName }: IGoogleIdentity): Promise<void> {
    // Nobody knows this password; the email with a reset link sets a usable one.
    const passwordHash = await this.passwords.hash(randomBytes(48).toString('base64url'));
    const customer = {
      email,
      googleSubject: subject,
      passwordHash,
      firstName: firstName ?? UNKNOWN_FIRST_NAME,
      lastName: lastName ?? '',
      gender: null,
      phone: null,
      address: null,
    };
    await this.unitOfWork.run((transaction) => this.accounts.add(customer, transaction));
  }
}
