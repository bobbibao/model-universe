import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { DomainError } from '#common/domain/domain.error.js';
import { InvalidRequestError, UnauthorizedError } from '#common/domain/errors.js';
import { hashSessionToken } from '../../../../domain/sessions/session.policy.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../../accounts/ports/account.repository.interface.js';
import { type IPasswordHasher, PASSWORD_HASHER } from '../../ports/password-hasher.interface.js';
import { type ISessionRepository, SESSION_REPOSITORY } from '../../../sessions/ports/session.repository.interface.js';
import { PasswordGate } from '../../services/password.gate.js';
import { ChangePasswordCommand } from './change-password.command.js';

@CommandHandler(ChangePasswordCommand)
export class ChangePasswordHandler implements ICommandHandler<ChangePasswordCommand> {
  constructor(
    private readonly gate: PasswordGate,
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(SESSION_REPOSITORY) private readonly sessions: ISessionRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: IPasswordHasher,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** The same limits as signing in: a stolen session must not be a way to guess the password. */
  async execute(command: ChangePasswordCommand): Promise<void> {
    const { userId, oldPassword: password, sourceIp } = command;
    const credentials = await this.accounts.findCredentialsById(userId);
    if (!credentials) throw new UnauthorizedError('Sign in to continue.');
    const { email } = credentials.account.props;
    try {
      await this.gate.pass({ email, password, sourceIp }, ({ sessionVersion }) => this.change(command, sessionVersion));
    } catch (error) {
      if (!(error instanceof DomainError) || error.reason !== 'INVALID_CREDENTIALS') throw error;
      throw new InvalidRequestError('The old password is wrong.', { reason: 'WRONG_PASSWORD', cause: error });
    }
  }

  private async change(
    { userId, newPassword, sessionTokens }: ChangePasswordCommand,
    sessionVersion: number,
  ): Promise<void> {
    const passwordHash = await this.passwords.hash(newPassword);
    await this.unitOfWork.run(async (transaction) => {
      await this.accounts.changePassword(userId, passwordHash, transaction);
      await this.accounts.endSessions(userId, transaction);
      await this.sessions.keepWhenOthersEnd(
        sessionTokens.map(hashSessionToken),
        { userId, sessionVersion },
        transaction,
      );
    });
  }
}
