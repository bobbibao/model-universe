import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ForbiddenError, NotFoundError } from '#common/domain/errors.js';
import type { Account } from '../../../domain/account.entity.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../ports/account.repository.interface.js';
import { type IScopeHistory, SCOPE_HISTORY } from '../../ports/scope-history.interface.js';
import { AssignScopesCommand } from './assign-scopes.command.js';

@CommandHandler(AssignScopesCommand)
export class AssignScopesHandler implements ICommandHandler<AssignScopesCommand> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(SCOPE_HISTORY) private readonly history: IScopeHistory,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** The scopes the admin has already leave no second entry in the history. */
  async execute({ assignment: { userId, scopes, reason, actor } }: AssignScopesCommand): Promise<Account> {
    if (!actor.isOwner)
      throw new ForbiddenError('Only the shop owner may assign scopes.', { reason: 'OWNER_REQUIRED' });
    return this.unitOfWork.run(async (transaction) => {
      const account = await this.accounts.lockById(userId, transaction);
      if (!account) throw new NotFoundError('The account was not found.');
      const previousScopes = account.props.commerceScopes;
      if (!account.assignScopes(scopes)) return account;
      const saved = await this.accounts.save(account, transaction);
      await this.history.add(
        { userId, scopes: saved.props.commerceScopes, previousScopes, assignedByUserId: actor.userId, reason },
        transaction,
      );
      return saved;
    });
  }
}
