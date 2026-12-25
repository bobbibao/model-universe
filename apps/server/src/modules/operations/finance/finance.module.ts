import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { OrdersModule } from '../../sales/orders/index.js';
import { AdminCostTypesController } from './controllers/admin-cost-types.controller.js';
import { AdminExpensesController } from './controllers/admin-expenses.controller.js';
import { AdminOrderReviewsController } from './controllers/admin-order-reviews.controller.js';
import { CostTypeChangeModel } from './models/cost-type-change.model.js';
import { CostTypeModel } from './models/cost-type.model.js';
import { CostTypesService } from './services/cost-types.service.js';
import { ExpenseModel } from './models/expense.model.js';
import { ExpensesService } from './services/expenses.service.js';
import { ORDER_RECORDS } from './interfaces/order-records.interface.js';
import { OrderReviewModel } from './models/order-review.model.js';
import { OrderReviewsService } from './services/order-reviews.service.js';
import { SequelizeOrderRecords } from './repositories/sequelize-order.records.js';

@Module({
  imports: [
    OrdersModule,
    SequelizeModule.forFeature([CostTypeModel, CostTypeChangeModel, ExpenseModel, OrderReviewModel]),
  ],
  controllers: [AdminCostTypesController, AdminExpensesController, AdminOrderReviewsController],
  providers: [
    { provide: ORDER_RECORDS, useClass: SequelizeOrderRecords },
    CostTypesService,
    ExpensesService,
    OrderReviewsService,
  ],
})
export class FinanceModule {}
