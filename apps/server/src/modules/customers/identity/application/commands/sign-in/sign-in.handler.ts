import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DomainError } from '#common/domain/domain.error.js';
import { ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import { RateLimitedError } from '#common/domain/rate-limited.error.js';
import { createSessionToken, hashSessionToken, sessionExpiry } from '../../../domain/session.policy.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../ports/account.repository.interface.js';
import { type IPasswordHasher, PASSWORD_HASHER } from '../../ports/password-hasher.interface.js';
import { type ISessionRepository, SESSION_REPOSITORY } from '../../ports/session.repository.interface.js';
import { type ISignInLimiter, SIGN_IN_LIMITER } from '../../ports/sign-in-limiter.interface.js';
import { type ISignedIn, SignInCommand } from './sign-in.command.js';

@CommandHandler(SignInCommand)
export class SignInHandler implements ICommandHandler<SignInCommand> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(SESSION_REPOSITORY) private readonly sessions: ISessionRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: IPasswordHasher,
    @Inject(SIGN_IN_LIMITER) private readonly limiter: ISignInLimiter,
  ) {}

  async execute(command: SignInCommand): Promise<ISignedIn> {
    const waitSeconds = await this.limiter.take(command);
    if (waitSeconds !== null) {
      throw new RateLimitedError('Too many failed sign-ins. Try again later.', waitSeconds, 'TOO_MANY_SIGN_INS');
    }
    try {
      const signedIn = await this.signIn(command);
      await this.limiter.clear(command);
      return signedIn;
    } catch (error) {
      // Only a refusal counts: a fault of ours must not lock the person out.
      if (!(error instanceof DomainError)) await this.limiter.giveBack(command);
      throw error;
    }
  }

  private async signIn({ email, password }: SignInCommand): Promise<ISignedIn> {
    const credentials = await this.accounts.findCredentials(email);
    const isRight = await this.passwords.verify(password, credentials?.passwordHash);
    // The same answer for an unknown email address and a wrong password.
    if (!credentials || !isRight) {
      throw new InvalidRequestError('The email address or the password is wrong.', { reason: 'INVALID_CREDENTIALS' });
    }
    const { account, sessionVersion } = credentials;
    if (!account.props.isActive) throw new ForbiddenError('This account is locked.', { reason: 'ACCOUNT_LOCKED' });

    const sessionToken = createSessionToken();
    const expiresAt = sessionExpiry(new Date());
    await this.sessions.add({
      tokenHash: hashSessionToken(sessionToken),
      audience: 'shop',
      userId: account.props.id,
      sessionVersion,
      expiresAt,
    });
    return { account, sessionToken, expiresAt };
  }
}
