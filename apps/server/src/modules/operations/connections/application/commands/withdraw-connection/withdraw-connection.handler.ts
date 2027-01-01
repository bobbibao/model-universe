import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { findApplication } from '../../../domain/known-application.policy.js';
import { CONNECTION_REPOSITORY, type IConnectionRepository } from '../../ports/connection.repository.interface.js';
import { WithdrawConnectionCommand } from './withdraw-connection.command.js';

@CommandHandler(WithdrawConnectionCommand)
export class WithdrawConnectionHandler implements ICommandHandler<WithdrawConnectionCommand> {
  constructor(
    @Inject(CONNECTION_REPOSITORY) private readonly connections: IConnectionRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute({ connectionId, actor: { userId, isAdmin }, audience }: WithdrawConnectionCommand): Promise<void> {
    await this.unitOfWork.run(async (transaction) => {
      const how = { end: 'withdrawn', audience, userId: isAdmin ? undefined : userId } as const;
      const connection = await this.connections.end(connectionId, how, transaction);
      if (!connection) throw new NotFoundError('There is no such connection any more.', { reason: 'CONNECTION_ENDED' });
      const { clientId, userId: ofUserId } = connection.props;
      await this.auditLog.record(
        {
          ...{ actorUserId: userId, action: 'connections.withdraw' },
          ...{ entityType: 'connection', entityId: connectionId },
          details: { application: findApplication(clientId)?.name ?? clientId, ofUserId },
        },
        transaction,
      );
    });
  }
}
