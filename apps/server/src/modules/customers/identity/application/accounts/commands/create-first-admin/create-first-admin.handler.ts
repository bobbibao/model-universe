import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../ports/account.repository.interface.js';
import { type IPasswordHasher, PASSWORD_HASHER } from '../../../passwords/ports/password-hasher.interface.js';
import { CreateFirstAdminCommand } from './create-first-admin.command.js';

@CommandHandler(CreateFirstAdminCommand)
export class CreateFirstAdminHandler implements ICommandHandler<CreateFirstAdminCommand> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: IPasswordHasher,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** The api and the worker start together; the second one finds the email address taken and adds nothing. */
  async execute({ email, password }: CreateFirstAdminCommand): Promise<void> {
    if (await this.accounts.hasAdmin()) return;
    const person = { firstName: 'Admin', lastName: 'Model Universe', gender: null, phone: null, address: null };
    const passwordHash = await this.passwords.hash(password);
    await this.unitOfWork.run((transaction) =>
      this.accounts.add({ ...person, email, passwordHash, role: 'ADMIN' }, transaction),
    );
  }
}
