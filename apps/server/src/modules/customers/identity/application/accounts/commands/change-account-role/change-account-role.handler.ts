import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import type { Account } from '../../../../domain/accounts/account.entity.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../ports/account.repository.interface.js';
import { ChangeAccountRoleCommand } from './change-account-role.command.js';

@CommandHandler(ChangeAccountRoleCommand)
export class ChangeAccountRoleHandler implements ICommandHandler<ChangeAccountRoleCommand> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** The same role again changes nothing, so a repeated request takes away neither new scopes nor new sessions. */
  execute({ userId, role, actorUserId, ownerEmail }: ChangeAccountRoleCommand): Promise<Account> {
    return this.unitOfWork.run(async (transaction) => {
      const account = await this.accounts.lockById(userId, transaction);
      if (!account) throw new NotFoundError('The account was not found.');
      account.assertMayBeChangedBy(actorUserId, ownerEmail);
      const { role: previousRole, commerceScopes: previousScopes } = account.props;
      if (!account.changeRole(role, actorUserId)) return account;
      await this.accounts.endSessions(userId, transaction);
      const saved = await this.accounts.save(account, transaction);
      await this.auditLog.record(
        {
          actorUserId,
          action: 'identity.change_role',
          entityType: 'user',
          entityId: userId,
          details: { role, previousRole, previousScopes },
        },
        transaction,
      );
      return saved;
    });
  }
}
