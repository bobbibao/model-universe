import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { UnavailableError } from '#common/domain/errors.js';
import { AUTHORIZATION_SERVER, type IAuthorizationServer } from '../../ports/authorization-server.interface.js';
import {
  CONNECTION_SWITCH_REPOSITORY,
  type IConnectionSwitchRepository,
} from '../../ports/connection-switch.repository.interface.js';
import { SwitchConnectionsCommand } from './switch-connections.command.js';

@CommandHandler(SwitchConnectionsCommand)
export class SwitchConnectionsHandler implements ICommandHandler<SwitchConnectionsCommand> {
  constructor(
    @Inject(AUTHORIZATION_SERVER) private readonly server: IAuthorizationServer,
    @Inject(CONNECTION_SWITCH_REPOSITORY) private readonly switches: IConnectionSwitchRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  async execute({ wanted, actorUserId }: SwitchConnectionsCommand): Promise<void> {
    if (wanted.isOn && !this.server.isConfigured)
      throw new UnavailableError('The server has no key for connections (CONNECTIONS_KEY).', {
        reason: 'CONNECTIONS_NOT_CONFIGURED',
      });
    await this.unitOfWork.run(async (transaction) => {
      const { name, isOn } = await this.switches.change(wanted, transaction);
      await this.auditLog.record(
        {
          ...{ actorUserId, action: 'connections.switch', details: { name, isOn } },
          ...{ entityType: 'connection_setting', entityId: name },
        },
        transaction,
      );
    });
  }
}
