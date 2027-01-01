import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../../accounts/account.repository.interface.js';
import { type ISecondFactorRepository, SECOND_FACTOR_REPOSITORY } from '../../second-factor.repository.interface.js';
import { ResetSecondFactorCommand } from './reset-second-factor.command.js';

@CommandHandler(ResetSecondFactorCommand)
export class ResetSecondFactorHandler implements ICommandHandler<ResetSecondFactorCommand> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(SECOND_FACTOR_REPOSITORY) private readonly factors: ISecondFactorRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** Also ends every session, because the lost phone may be signed in. A second call changes nothing. */
  execute({ userId, actorUserId, ownerEmail }: ResetSecondFactorCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const account = await this.accounts.lockById(userId, transaction);
      account?.assertSecondFactorMayBeResetBy(actorUserId, ownerEmail);
      if (!(await this.factors.remove(userId, transaction))) return;
      await this.accounts.endSessions(userId, transaction);
      await this.auditLog.record(
        { actorUserId, action: 'identity.reset_second_factor', entityType: 'user', entityId: userId, details: {} },
        transaction,
      );
    });
  }
}
