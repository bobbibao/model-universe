import { Global, Module } from '@nestjs/common';
import { AUDIT_LOG } from '#common/application/audit-log.interface.js';
import { INCIDENT_LOG } from '#common/application/incident-log.interface.js';
import { AuditLog } from './audit.log.js';
import { IncidentLog } from './incident.log.js';

@Global()
@Module({
  providers: [
    { provide: AUDIT_LOG, useClass: AuditLog },
    { provide: INCIDENT_LOG, useClass: IncidentLog },
  ],
  exports: [AUDIT_LOG, INCIDENT_LOG],
})
export class AuditModule {}
