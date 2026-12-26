import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { PoliciesFacade } from '../../../../../../operations/policies/index.js';
import type { Account } from '../../../../domain/accounts/account.entity.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../ports/account.repository.interface.js';
import { AssignScopesCommand } from './assign-scopes.command.js';

@CommandHandler(AssignScopesCommand)
export class AssignScopesHandler implements ICommandHandler<AssignScopesCommand> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly policies: PoliciesFacade,
  ) {}

  /** The scopes the account has already leave no second entry in the history. */
  execute({ assignment: { userId, scopes, reason, assignedByUserId } }: AssignScopesCommand): Promise<Account> {
    return this.unitOfWork.run(async (transaction) => {
      const account = await this.accounts.lockById(userId, transaction);
      if (!account) throw new NotFoundError('The account was not found.');
      const previousScopes = account.props.commerceScopes;
      if (!account.assignScopes(scopes)) return account;
      const saved = await this.accounts.save(account, transaction);
      await this.policies.recordScopes(
        { userId, scopes: saved.props.commerceScopes, previousScopes, assignedByUserId, reason },
        transaction,
      );
      return saved;
    });
  }
}
