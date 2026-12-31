import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { InventoryModule } from '../../catalog/inventory/index.js';
import { OrdersModule } from '../../sales/orders/index.js';
import { PaymentsModule } from '../../sales/payments/index.js';
import { ShippingModule } from '../../sales/shipping/index.js';
import { AdminCostTypesController } from './controllers/admin-cost-types.controller.js';
import { AdminExpenseDraftsController } from './controllers/admin-expense-drafts.controller.js';
import { AdminExpensesController } from './controllers/admin-expenses.controller.js';
import { AdminOrderReviewsController } from './controllers/admin-order-reviews.controller.js';
import { BookBuybackOnBuybackPaidHandler } from './event-handlers/book-buyback-on-buyback-paid.handler.js';
import { FinanceFacade } from './finance.facade.js';
import { CostTypeChangeModel } from './models/cost-type-change.model.js';
import { CostTypeModel } from './models/cost-type.model.js';
import { CostTypesService } from './services/cost-types.service.js';
import { ExpenseDraftModel } from './models/expense-draft.model.js';
import { ExpenseDraftsService } from './services/expense-drafts.service.js';
import { ExpenseModel } from './models/expense.model.js';
import { ExpensesService } from './services/expenses.service.js';
import { OrderReviewModel } from './models/order-review.model.js';
import { OrderReviewsService } from './services/order-reviews.service.js';

@Module({
  imports: [
    InventoryModule,
    OrdersModule,
    PaymentsModule,
    ShippingModule,
    SequelizeModule.forFeature([CostTypeModel, CostTypeChangeModel, ExpenseModel, ExpenseDraftModel, OrderReviewModel]),
  ],
  controllers: [
    AdminCostTypesController,
    AdminExpensesController,
    AdminExpenseDraftsController,
    AdminOrderReviewsController,
  ],
  providers: [
    CostTypesService,
    ExpensesService,
    ExpenseDraftsService,
    OrderReviewsService,
    BookBuybackOnBuybackPaidHandler,
    FinanceFacade,
  ],
  exports: [FinanceFacade],
})
export class FinanceModule {}
