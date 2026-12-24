import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { IdentityModule } from '../../customers/identity/index.js';
import { AdminAuditEventsController } from './admin-audit-events.controller.js';
import { AdminIncidentsController } from './admin-incidents.controller.js';
import { AuditEventModel } from './audit-event.model.js';
import { AuditEventsService } from './audit-events.service.js';
import { AuditFacade } from './audit.facade.js';
import { ClientErrorsController } from './client-errors.controller.js';
import { IncidentGroupModel } from './incident-group.model.js';
import { IncidentModel } from './incident.model.js';
import { IncidentsService } from './incidents.service.js';

/** Reads the logs that `platform/audit` writes. */
@Module({
  imports: [IdentityModule, SequelizeModule.forFeature([AuditEventModel, IncidentGroupModel, IncidentModel])],
  controllers: [AdminAuditEventsController, AdminIncidentsController, ClientErrorsController],
  providers: [AuditEventsService, IncidentsService, AuditFacade],
  exports: [AuditFacade],
})
export class AuditModule {}
