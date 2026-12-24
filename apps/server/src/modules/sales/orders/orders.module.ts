import { Module, type OnModuleInit } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { InventoryModule } from '../../catalog/inventory/index.js';
import { PaymentsFacade, PaymentsModule } from '../payments/index.js';
import { CancelOrderHandler } from './application/commands/cancel-order/cancel-order.handler.js';
import { CancelOverdueOrdersHandler } from './application/commands/cancel-overdue-orders/cancel-overdue-orders.handler.js';
import { CancelOwnOrderHandler } from './application/commands/cancel-own-order/cancel-own-order.handler.js';
import { ChangeOrderStatusHandler } from './application/commands/change-order-status/change-order-status.handler.js';
import { ConfirmOrdersHandler } from './application/commands/confirm-orders/confirm-orders.handler.js';
import { RejectCancellationHandler } from './application/commands/reject-cancellation/reject-cancellation.handler.js';
import { ORDER_READER } from './application/ports/order.reader.interface.js';
import { ORDER_REPOSITORY } from './application/ports/order.repository.interface.js';
import { SHOP_RECORDS } from './application/ports/shop-records.interface.js';
import { WAYBILLS } from './application/ports/waybills.interface.js';
import { GetOrderHandler } from './application/queries/get-order/get-order.handler.js';
import { GetOwnOrderHandler } from './application/queries/get-own-order/get-own-order.handler.js';
import { OrderCanceller } from './application/services/order.canceller.js';
import { OrderPayableSource } from './application/services/order.payable-source.js';
import { OrderItemModel } from './infrastructure/persistence/order-item.model.js';
import { OrderModel } from './infrastructure/persistence/order.model.js';
import { SequelizeOrderReader } from './infrastructure/persistence/sequelize-order.reader.js';
import { SequelizeOrderRepository } from './infrastructure/persistence/sequelize-order.repository.js';
import { SequelizeShopRecords } from './infrastructure/persistence/sequelize-shop.records.js';
import { SequelizeWaybills } from './infrastructure/persistence/sequelize-waybills.js';
import { OrdersFacade } from './orders.facade.js';
import { AdminOrderController } from './presentation/admin/admin-order.controller.js';
import { OrderController } from './presentation/customer/order.controller.js';

@Module({
  imports: [CqrsModule, InventoryModule, PaymentsModule, SequelizeModule.forFeature([OrderModel, OrderItemModel])],
  controllers: [OrderController, AdminOrderController],
  providers: [
    { provide: ORDER_REPOSITORY, useClass: SequelizeOrderRepository },
    { provide: ORDER_READER, useClass: SequelizeOrderReader },
    { provide: SHOP_RECORDS, useClass: SequelizeShopRecords },
    { provide: WAYBILLS, useClass: SequelizeWaybills },
    OrderPayableSource,
    OrderCanceller,
    ConfirmOrdersHandler,
    ChangeOrderStatusHandler,
    CancelOrderHandler,
    CancelOwnOrderHandler,
    RejectCancellationHandler,
    CancelOverdueOrdersHandler,
    GetOrderHandler,
    GetOwnOrderHandler,
    OrdersFacade,
  ],
  exports: [OrdersFacade],
})
export class OrdersModule implements OnModuleInit {
  constructor(
    private readonly payments: PaymentsFacade,
    private readonly payable: OrderPayableSource,
  ) {}

  onModuleInit(): void {
    this.payments.registerPayable(this.payable);
  }
}
