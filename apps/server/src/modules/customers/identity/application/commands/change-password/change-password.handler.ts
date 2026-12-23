import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { InvalidRequestError } from '#common/domain/errors.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../ports/account.repository.interface.js';
import { type IPasswordHasher, PASSWORD_HASHER } from '../../ports/password-hasher.interface.js';
import { ChangePasswordCommand } from './change-password.command.js';

@CommandHandler(ChangePasswordCommand)
export class ChangePasswordHandler implements ICommandHandler<ChangePasswordCommand> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: IPasswordHasher,
  ) {}

  async execute({ userId, oldPassword, newPassword }: ChangePasswordCommand): Promise<void> {
    const credentials = await this.accounts.findCredentialsById(userId);
    if (!(await this.passwords.verify(oldPassword, credentials?.passwordHash))) {
      throw new InvalidRequestError('The old password is wrong.', { reason: 'WRONG_PASSWORD' });
    }
    await this.accounts.changePassword(userId, await this.passwords.hash(newPassword));
  }
}
