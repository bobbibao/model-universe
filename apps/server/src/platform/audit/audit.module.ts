import { Global, Module } from '@nestjs/common';
import { AUDIT_LOG } from '#common/application/audit-log.interface.js';
import { SequelizeAuditLog } from './sequelize-audit.log.js';

@Global()
@Module({ providers: [{ provide: AUDIT_LOG, useClass: SequelizeAuditLog }], exports: [AUDIT_LOG] })
export class AuditModule {}
