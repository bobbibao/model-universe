import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { IdentityModule } from '../../customers/identity/index.js';
import { AdminAuditEventsController } from './controllers/admin-audit-events.controller.js';
import { AdminIncidentsController } from './controllers/admin-incidents.controller.js';
import { AuditEventModel } from './models/audit-event.model.js';
import { AuditEventsService } from './services/audit-events.service.js';
import { AuditFacade } from './audit.facade.js';
import { ClientErrorsController } from './controllers/client-errors.controller.js';
import { IncidentGroupModel } from './models/incident-group.model.js';
import { IncidentModel } from './models/incident.model.js';
import { IncidentsService } from './services/incidents.service.js';

/** Reads the logs that `platform/audit` writes. */
@Module({
  imports: [IdentityModule, SequelizeModule.forFeature([AuditEventModel, IncidentGroupModel, IncidentModel])],
  controllers: [AdminAuditEventsController, AdminIncidentsController, ClientErrorsController],
  providers: [AuditEventsService, IncidentsService, AuditFacade],
  exports: [AuditFacade],
})
export class AuditModule {}
