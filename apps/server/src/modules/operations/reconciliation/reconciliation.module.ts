import { Module } from '@nestjs/common';
import { AdminReconciliationController } from './admin-reconciliation.controller.js';
import { DifferenceFinder } from './difference.finder.js';
import { ReconciliationFacade } from './reconciliation.facade.js';
import { PricingModule } from '../../catalog/pricing/index.js';
import { ProductsModule } from '../../catalog/products/index.js';
import { LoyaltyModule } from '../../customers/loyalty/index.js';
import { ShippingModule } from '../../sales/shipping/index.js';
import { NotificationsModule } from '../notifications/index.js';
import { ProductGapsService } from './product-gaps.service.js';

/** Holds the records of orders, payments and stock against each other, and looks for what products lack. */
@Module({
  imports: [LoyaltyModule, NotificationsModule, PricingModule, ProductsModule, ShippingModule],
  controllers: [AdminReconciliationController],
  providers: [DifferenceFinder, ProductGapsService, ReconciliationFacade],
  exports: [ReconciliationFacade],
})
export class ReconciliationModule {}
