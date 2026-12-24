import { Global, Module } from '@nestjs/common';
import { AUDIT_LOG } from '#common/application/audit-log.interface.js';
import { INCIDENT_LOG } from '#common/application/incident-log.interface.js';
import { SequelizeAuditLog } from './sequelize-audit.log.js';
import { SequelizeIncidentLog } from './sequelize-incident.log.js';

@Global()
@Module({
  providers: [
    { provide: AUDIT_LOG, useClass: SequelizeAuditLog },
    { provide: INCIDENT_LOG, useClass: SequelizeIncidentLog },
  ],
  exports: [AUDIT_LOG, INCIDENT_LOG],
})
export class AuditModule {}
