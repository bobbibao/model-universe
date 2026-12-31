import { Module, type OnModuleInit } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SequelizeModule } from '@nestjs/sequelize';
import { InventoryModule } from '../../catalog/inventory/index.js';
import { PaymentsFacade, PaymentsModule } from '../payments/index.js';
import { LoyaltyModule } from '../../customers/loyalty/index.js';
import { IdentityFacade, IdentityModule } from '../../customers/identity/index.js';
import { RefundsModule } from '../refunds/index.js';
import { CancelOrderHandler } from './application/commands/cancel-order/cancel-order.handler.js';
import { CancelOverdueOrdersHandler } from './application/commands/cancel-overdue-orders/cancel-overdue-orders.handler.js';
import { CancelOwnOrderHandler } from './application/commands/cancel-own-order/cancel-own-order.handler.js';
import { ChangeOrderStatusHandler } from './application/commands/change-order-status/change-order-status.handler.js';
import { ConfirmOrdersHandler } from './application/commands/confirm-orders/confirm-orders.handler.js';
import { RejectCancellationHandler } from './application/commands/reject-cancellation/reject-cancellation.handler.js';
import { ORDER_BOOKS_READER } from './application/ports/order-books.reader.interface.js';
import { ORDER_FIGURES_READER } from './application/ports/order-figures.reader.interface.js';
import { ORDER_READER } from './application/ports/order.reader.interface.js';
import { ORDER_REPOSITORY } from './application/ports/order.repository.interface.js';
import { WAYBILLS } from './application/ports/waybills.interface.js';
import { CountOwnOrdersHandler } from './application/queries/count-own-orders/count-own-orders.handler.js';
import { GetOrderStatsHandler } from './application/queries/get-order-stats/get-order-stats.handler.js';
import { ListOrdersHandler } from './application/queries/list-orders/list-orders.handler.js';
import { ListOwnOrdersHandler } from './application/queries/list-own-orders/list-own-orders.handler.js';
import { OrderPurchaseSource } from './application/services/order.purchase-source.js';
import { OwnOrderPresenter } from './application/services/own-order.presenter.js';
import { GetOrderHandler } from './application/queries/get-order/get-order.handler.js';
import { GetOwnOrderHandler } from './application/queries/get-own-order/get-own-order.handler.js';
import { OrderMover } from './application/services/order.mover.js';
import { ReturnRegistry } from './application/services/return.registry.js';
import { WaybillRegistry } from './application/services/waybill.registry.js';
import { GiftsModule } from '../gifts/index.js';
import { OrderCanceller } from './application/services/order.canceller.js';
import { OrderPayableSource } from './application/services/order.payable-source.js';
import { OrderItemModel } from './infrastructure/persistence/order-item.model.js';
import { OrderModel } from './infrastructure/persistence/order.model.js';
import { OrderBooksReader } from './infrastructure/persistence/order-books.reader.js';
import { OrderFiguresReader } from './infrastructure/persistence/order-figures.reader.js';
import { OrderReader } from './infrastructure/persistence/order.reader.js';
import { OrderRepository } from './infrastructure/persistence/order.repository.js';
import { OrdersFacade } from './orders.facade.js';
import { AdminOrderController } from './presentation/admin/admin-order.controller.js';
import { OrderController } from './presentation/customer/order.controller.js';

@Module({
  imports: [
    CqrsModule,
    GiftsModule,
    IdentityModule,
    InventoryModule,
    LoyaltyModule,
    PaymentsModule,
    RefundsModule,
    SequelizeModule.forFeature([OrderModel, OrderItemModel]),
  ],
  controllers: [OrderController, AdminOrderController],
  providers: [
    { provide: ORDER_REPOSITORY, useClass: OrderRepository },
    { provide: ORDER_READER, useClass: OrderReader },
    { provide: ORDER_BOOKS_READER, useClass: OrderBooksReader },
    { provide: ORDER_FIGURES_READER, useClass: OrderFiguresReader },
    ReturnRegistry,
    WaybillRegistry,
    { provide: WAYBILLS, useExisting: WaybillRegistry },
    OrderPayableSource,
    OrderCanceller,
    OrderMover,
    OrderPurchaseSource,
    OwnOrderPresenter,
    ConfirmOrdersHandler,
    ChangeOrderStatusHandler,
    CancelOrderHandler,
    CancelOwnOrderHandler,
    RejectCancellationHandler,
    CancelOverdueOrdersHandler,
    GetOrderHandler,
    GetOwnOrderHandler,
    GetOrderStatsHandler,
    ListOrdersHandler,
    ListOwnOrdersHandler,
    CountOwnOrdersHandler,
    OrdersFacade,
  ],
  exports: [OrdersFacade],
})
export class OrdersModule implements OnModuleInit {
  constructor(
    private readonly payments: PaymentsFacade,
    private readonly payable: OrderPayableSource,
    private readonly identity: IdentityFacade,
    private readonly purchases: OrderPurchaseSource,
  ) {}

  onModuleInit(): void {
    this.payments.registerPayable(this.payable);
    this.identity.registerPurchases(this.purchases);
  }
}
