import { Module } from '@nestjs/common';
import { IdentityModule } from '../../customers/identity/index.js';
import { OperationCatalogue } from './services/operation.catalogue.js';
import { OperationRunner } from './services/operation.runner.js';

/** The routes of the API for the tools of applications: which there are, and running one as the person of a connection. */
@Module({
  imports: [IdentityModule],
  providers: [OperationCatalogue, OperationRunner],
  exports: [OperationCatalogue, OperationRunner],
})
export class ApiBridgeModule {}
