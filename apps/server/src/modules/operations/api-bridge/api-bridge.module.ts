import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { PublicWebReader } from '#platform/http/public-web.reader.js';
import { IdentityModule } from '../../customers/identity/index.js';
import { ConnectionsModule } from '../connections/index.js';
import { AdminApplicationChangeController } from './controllers/admin-application-change.controller.js';
import { ApplicationChangeModel } from './models/application-change.model.js';
import { ApplicationChangesService } from './services/application-changes.service.js';
import { OperationCatalogue } from './services/operation.catalogue.js';
import { OperationRunner } from './services/operation.runner.js';
import { PictureReader } from './services/picture.reader.js';
import { StateReader } from './services/state.reader.js';
import { BridgeRuns } from './tools/bridge.runs.js';

/** The routes of the API for the tools of applications: which there are, and running one as the person of a connection. */
@Module({
  imports: [ConnectionsModule, IdentityModule, SequelizeModule.forFeature([ApplicationChangeModel])],
  controllers: [AdminApplicationChangeController],
  providers: [
    PublicWebReader,
    ApplicationChangesService,
    BridgeRuns,
    OperationCatalogue,
    OperationRunner,
    PictureReader,
    StateReader,
  ],
  exports: [ApplicationChangesService, BridgeRuns, OperationCatalogue, OperationRunner, PictureReader],
})
export class ApiBridgeModule {}
