import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, ForbiddenError, NotFoundError } from '#common/domain/errors.js';
import { findApplication } from '../../../domain/known-application.policy.js';
import { CONNECTION_REPOSITORY, type IConnectionRepository } from '../../ports/connection.repository.interface.js';
import { ChangeScopesCommand } from './change-scopes.command.js';

@CommandHandler(ChangeScopesCommand)
export class ChangeScopesHandler implements ICommandHandler<ChangeScopesCommand> {
  constructor(
    @Inject(CONNECTION_REPOSITORY) private readonly connections: IConnectionRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute({ connectionId, wanted, expected, actor }: ChangeScopesCommand): Promise<void> {
    const { userId, isOwner, hasStepUp } = actor;
    await this.unitOfWork.run(async (transaction) => {
      const connection = await this.connections.lock(connectionId, 'admin', isOwner ? undefined : userId, transaction);
      if (!connection) throw new NotFoundError('There is no such connection any more.', { reason: 'CONNECTION_ENDED' });
      const blockedScopes = connection.blockedBeside(wanted);
      const { openScopes } = connection;
      if (openScopes.length !== expected.length || openScopes.some((scope) => !expected.includes(scope)))
        throw new ConflictError('Somebody changed these rights meanwhile.', { reason: 'SETTINGS_CHANGED' });
      const opened = wanted.filter((scope) => !openScopes.includes(scope));
      const blocked = openScopes.filter((scope) => blockedScopes.includes(scope));
      if (opened.length === 0 && blocked.length === 0) return;
      // Like the consent itself. To take something away nobody has to prove more than for ending the connection.
      if (opened.length > 0 && !hasStepUp)
        throw new ForbiddenError('Enter the password again first.', { reason: 'STEP_UP_REQUIRED' });
      await this.connections.block(connectionId, blockedScopes, transaction);
      const { clientId, userId: ofUserId } = connection.props;
      await this.auditLog.record(
        {
          ...{ actorUserId: userId, action: 'connections.changeScopes' },
          ...{ entityType: 'connection', entityId: connectionId },
          details: { application: findApplication(clientId)?.name ?? clientId, ofUserId, opened, blocked },
        },
        transaction,
      );
    });
  }
}
