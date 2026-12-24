import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { OrdersModule } from '../../sales/orders/index.js';
import { AdminCostTypesController } from './admin-cost-types.controller.js';
import { AdminExpensesController } from './admin-expenses.controller.js';
import { AdminOrderReviewsController } from './admin-order-reviews.controller.js';
import { CostTypeChangeModel } from './cost-type-change.model.js';
import { CostTypeModel } from './cost-type.model.js';
import { CostTypesService } from './cost-types.service.js';
import { ExpenseModel } from './expense.model.js';
import { ExpensesService } from './expenses.service.js';
import { ORDER_RECORDS } from './order-records.interface.js';
import { OrderReviewModel } from './order-review.model.js';
import { OrderReviewsService } from './order-reviews.service.js';
import { SequelizeOrderRecords } from './sequelize-order.records.js';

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
