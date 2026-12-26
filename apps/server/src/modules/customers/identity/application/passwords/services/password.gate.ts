import { Inject, Injectable } from '@nestjs/common';
import { DomainError } from '#common/domain/domain.error.js';
import { ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import { RateLimitedError } from '#common/domain/rate-limited.error.js';
import {
  ACCOUNT_REPOSITORY,
  type IAccountRepository,
  type ICredentials,
} from '../../accounts/ports/account.repository.interface.js';
import { type IPasswordHasher, PASSWORD_HASHER } from '../ports/password-hasher.interface.js';
import {
  type ISignInAttempt,
  type ISignInLimiter,
  SIGN_IN_LIMITER,
} from '../../sessions/ports/sign-in-limiter.interface.js';
import { SecondFactorNeededError } from '../../second-factor/services/second-factor-needed.error.js';

export interface IPasswordAttempt extends ISignInAttempt {
  readonly password: string;
}

/** Email and password with the limits on failures: the first step of every way to sign in with them. */
@Injectable()
export class PasswordGate {
  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: IPasswordHasher,
    @Inject(SIGN_IN_LIMITER) private readonly limiter: ISignInLimiter,
  ) {}

  /** Runs `proceed` when the password is right; a refusal in there counts as a failure of the person too. */
  async pass<T>(attempt: IPasswordAttempt, proceed: (credentials: ICredentials) => Promise<T>): Promise<T> {
    const waitSeconds = await this.limiter.take(attempt);
    if (waitSeconds !== null) {
      throw new RateLimitedError('Too many failed sign-ins. Try again later.', waitSeconds, 'TOO_MANY_SIGN_INS');
    }
    try {
      const result = await proceed(await this.check(attempt));
      await this.limiter.clear(attempt);
      return result;
    } catch (error) {
      // Only a refusal counts: a fault of ours must not lock the person out.
      if (!(error instanceof DomainError) || error.code === 'unavailable' || error instanceof SecondFactorNeededError) {
        await this.limiter.giveBack(attempt);
      }
      throw error;
    }
  }

  private async check({ email, password }: IPasswordAttempt): Promise<ICredentials> {
    const credentials = await this.accounts.findCredentials(email);
    const isRight = await this.passwords.verify(password, credentials?.passwordHash);
    // The same answer for an unknown email address and a wrong password.
    if (!credentials || !isRight) {
      throw new InvalidRequestError('The email address or the password is wrong.', { reason: 'INVALID_CREDENTIALS' });
    }
    if (!credentials.account.props.isActive) {
      throw new ForbiddenError('This account is locked.', { reason: 'ACCOUNT_LOCKED' });
    }
    return credentials;
  }
}
