import { Module } from '@nestjs/common';
import { AdminReconciliationController } from './admin-reconciliation.controller.js';
import { DifferenceFinder } from './difference.finder.js';
import { ReconciliationFacade } from './reconciliation.facade.js';

/** Holds the records of orders, payments and stock against each other. */
@Module({
  controllers: [AdminReconciliationController],
  providers: [DifferenceFinder, ReconciliationFacade],
  exports: [ReconciliationFacade],
})
export class ReconciliationModule {}
