import { Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { Sequelize } from 'sequelize-typescript';
import type { IAuditEntry, IAuditLog } from '#common/application/audit-log.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { currentApplication } from '../context/acting-application.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';

@Injectable()
export class AuditLog implements IAuditLog {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly cls: ClsService,
  ) {}

  async record(
    { actorUserId, action, entityType, entityId, details }: IAuditEntry,
    transaction: ITransaction,
  ): Promise<void> {
    const application = currentApplication();
    await this.sequelize.query(
      `INSERT INTO audit.audit_event
         (actor_type, actor_user_id, action, entity_type, entity_id, outcome, diff, request_id, application, connection_id)
       VALUES ('user', :actorUserId, :action, :entityType, :entityId, 'success', :details, :requestId, :application,
         :connectionId)`,
      {
        replacements: {
          actorUserId,
          action,
          entityType,
          entityId: String(entityId),
          details: JSON.stringify(details),
          requestId: this.cls.isActive() ? this.cls.getId() : null,
          application: application?.name ?? null,
          connectionId: application?.connectionId ?? null,
        },
        transaction: toSequelizeTransaction(transaction),
      },
    );
  }
}
