import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import type { Account } from '../../../../domain/accounts/account.entity.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../ports/account.repository.interface.js';
import { ChangeAccountStatusCommand } from './change-account-status.command.js';

@CommandHandler(ChangeAccountStatusCommand)
export class ChangeAccountStatusHandler implements ICommandHandler<ChangeAccountStatusCommand> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ userId, isActive, actorUserId, ownerEmail }: ChangeAccountStatusCommand): Promise<Account> {
    return this.unitOfWork.run(async (transaction) => {
      const account = await this.accounts.lockById(userId, transaction);
      if (!account) throw new NotFoundError('The account was not found.');
      account.assertMayBeChangedBy(actorUserId, ownerEmail);
      if (!account.changeStatus(isActive, actorUserId)) return account;
      const saved = await this.accounts.save(account, transaction);
      await this.auditLog.record(
        { actorUserId, action: 'identity.change_status', entityType: 'user', entityId: userId, details: { isActive } },
        transaction,
      );
      return saved;
    });
  }
}
